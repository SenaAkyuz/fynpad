import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { accountIcon, accountName } from '@/components/accounts/accountMeta';
import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import { formatRelativeFuture } from '@/lib/format';
import { fromCents } from '@/lib/money';
import type { PlannedItem } from '@/lib/planning';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale } from '@/types';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Planlı kalemin başlığı: abonelikte servis adı, kuralda not/kategori, kartta hesap adı,
 * taksitte not/kategori, borçta kişi.
 */
export function plannedItemTitle(
  item: PlannedItem,
  category: Category | undefined,
  t: (key: string, opts?: Record<string, unknown>) => string
): string {
  if (item.type === 'card_due') {
    return t('planning.cardDue', { name: accountName(item.account, t) });
  }
  if (item.type === 'installment') {
    return item.plan.note || (category ? categoryLabel(category, t) : t('installments.title'));
  }
  if (item.type === 'debt_due') {
    return t(item.debt.direction === 'lent' ? 'debts.dueLent' : 'debts.dueBorrowed', {
      name: item.debt.personName,
    });
  }
  const r = item.rule;
  if (r.isSubscription && r.serviceName) return r.serviceName;
  if (r.note) return r.note;
  return category ? categoryLabel(category, t) : t('planning.recurring');
}

/**
 * Planlı ödeme/gelir satırı (Planlama + Takvim). Dokununca kaynağına gider: abonelik →
 * abonelik düzenleme, kural → tekrarlayan işlemler, kart → hesap detayı.
 */
export function PlannedItemRow({
  item,
  category,
  locale,
  showDate = true,
}: {
  item: PlannedItem;
  category: Category | undefined;
  locale: Locale;
  showDate?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const title = plannedItemTitle(item, category, t);

  const subtitleParts: string[] = [];
  if (showDate) subtitleParts.push(formatRelativeFuture(item.date, locale));
  if (item.type === 'rule') {
    subtitleParts.push(
      t(item.rule.isSubscription ? 'planning.subscription' : 'planning.recurring')
    );
  } else if (item.type === 'installment') {
    subtitleParts.push(
      t('installments.progress', { no: item.no, count: item.plan.installmentCount })
    );
  } else if (item.type === 'debt_due') {
    subtitleParts.push(t('debts.remaining'));
  } else {
    subtitleParts.push(t('planning.estimatedDebt'));
  }

  const onPress = () => {
    if (item.type === 'card_due') router.push(`/account-detail?id=${item.account.id}`);
    else if (item.type === 'installment') router.push(`/installment?id=${item.plan.id}`);
    else if (item.type === 'debt_due') router.push(`/debt-edit?id=${item.debt.id}`);
    else if (item.rule.isSubscription) router.push(`/subscription-edit?id=${item.rule.id}`);
    else router.push('/recurring-rules');
  };

  const income = item.kind === 'income';
  return (
    <MotionPressable scaleTo={PRESS_SCALE.row}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitleParts.join(', ')}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {item.type === 'card_due' ? (
        <CategoryIcon icon={accountIcon(item.account)} tone="neutral" size={40} />
      ) : item.type === 'debt_due' ? (
        <CategoryIcon icon="users" tone="neutral" size={40} />
      ) : (
        <CategoryIcon icon={category?.icon ?? 'repeat'} category={category} size={40} />
      )}
      <View style={styles.text}>
        <Text variant="labelMd" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
          {subtitleParts.join(', ')}
        </Text>
      </View>
      <AmountText
        amount={fromCents(income ? item.amountCents : -item.amountCents)}
        signed
        currency={item.currency}
        locale={locale}
        size={15}
        weight="600"
        color={income ? colors.secondary : colors.onSurface}
        dimColor={colors.onSurfaceVariant}
      />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    minHeight: 64,
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15 },
  pressed: { opacity: 0.7 },
});
