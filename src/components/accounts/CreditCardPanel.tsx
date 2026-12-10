import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ValueRow } from '@/components/planning/ValueRow';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import type { CardStatement } from '@/lib/creditCards';
import { formatCurrency, formatShortDate } from '@/lib/format';
import { unpostedRemainingCents } from '@/lib/installments';
import { fromCents } from '@/lib/money';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale } from '@/types';
import type { Account } from '@/types/account';
import type { InstallmentPlan } from '@/types/installment';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Kart detayı ek bölümleri: son ekstre (kesim, ödenen, kalan, son ödeme), "Ödeme yap"
 * (hesaplar arası transfer — gider değil) ve süren taksitler.
 */
export function CreditCardPanel({
  account,
  debtCents,
  statement,
  plans,
  categoryById,
  locale,
}: {
  account: Account;
  debtCents: number;
  statement: CardStatement | null;
  plans: readonly InstallmentPlan[];
  categoryById: ReadonlyMap<string, Category>;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const money = (c: number) => formatCurrency(fromCents(c), account.currency, locale);
  const active = plans.filter((p) => p.status === 'active');

  // Ödeme önerisi: ekstre kalanı varsa o, yoksa toplam borç.
  const suggested =
    statement && statement.remainingCents > 0 ? statement.remainingCents : debtCents;
  const pay = () =>
    router.push({
      pathname: '/transfer-edit',
      params: {
        toAccountId: account.id,
        amount: suggested > 0 ? String(fromCents(suggested)) : '',
      },
    });

  return (
    <>
      {statement ? (
        <ListGroup title={t('cards.statement')} titleVariant="small">
          <ValueRow
            label={t('cards.statementAmount')}
            hint={t('cards.closedOn', { date: formatShortDate(statement.closingDate, locale) })}
            value={money(statement.statementCents)}
          />
          {statement.paidSinceCents > 0 ? (
            <ValueRow label={t('cards.paidSince')} value={money(statement.paidSinceCents)} />
          ) : null}
          <ValueRow
            label={t('cards.remaining')}
            hint={
              statement.dueDate
                ? t('cards.dueOn', { date: formatShortDate(statement.dueDate, locale) })
                : undefined
            }
            value={money(statement.remainingCents)}
            emphasis
          />
          <ValueRow
            label={t('cards.periodSpend')}
            hint={t('cards.nextClosing', {
              date: formatShortDate(statement.nextClosingDate, locale),
            })}
            value={money(statement.periodSpendCents)}
          />
        </ListGroup>
      ) : null}

      {debtCents > 0 ? (
        <Button label={t('cards.pay')} icon="arrow-left-right" variant="secondary" onPress={pay} />
      ) : null}

      {active.length > 0 ? (
        <ListGroup
          title={t('installments.title')}
          titleVariant="small"
          inset={spacing.lg + 40 + spacing.md}
        >
          {active.map((p) => (
            <InstallmentRow
              key={p.id}
              plan={p}
              category={categoryById.get(p.categoryId)}
              locale={locale}
            />
          ))}
        </ListGroup>
      ) : null}
    </>
  );
}

export function InstallmentRow({
  plan,
  category,
  locale,
}: {
  plan: InstallmentPlan;
  category: Category | undefined;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const title = plan.note || (category ? categoryLabel(category, t) : t('installments.title'));
  const progress = t('installments.progress', {
    no: plan.generatedCount,
    count: plan.installmentCount,
  });
  const left = unpostedRemainingCents(plan);
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${progress}`}
      onPress={() => router.push(`/installment?id=${plan.id}`)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <CategoryIcon icon={category?.icon ?? 'credit-card'} category={category} size={40} />
      <View style={styles.text}>
        <Text variant="labelMd" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
          {plan.status === 'active'
            ? `${progress}, ${t('installments.leftShort')}`
            : t(`installments.status.${plan.status}`)}
        </Text>
      </View>
      {plan.status === 'active' ? (
        <AmountText
          amount={fromCents(left)}
          currency={plan.currency}
          locale={locale}
          size={15}
          weight="600"
          color={colors.onSurface}
          dimColor={colors.onSurfaceVariant}
        />
      ) : null}
      <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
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
