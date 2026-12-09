import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ServiceIcon } from '@/components/subscriptions/ServiceIconPicker';
import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import { formatRelativeFuture } from '@/lib/format';
import { nextOccurrenceDate } from '@/lib/recurring';
import { describeRecurrence } from '@/lib/recurringFormat';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale, RecurringFrequency, RecurringRule } from '@/types';

export type RecurringRuleItemProps = {
  rule: RecurringRule;
  category?: Category;
  locale: Locale;
  onPress: () => void;
};

const FREQ_KEY: Record<RecurringFrequency, string> = {
  daily: 'recurring.freqDaily',
  weekly: 'recurring.freqWeekly',
  monthly: 'recurring.freqMonthly',
  yearly: 'recurring.freqYearly',
};

/** Kuralın gösterim adı: abonelikte servis adı, yoksa not, yoksa kategori adı. */
export function recurringRuleTitle(
  rule: RecurringRule,
  category: Category | undefined,
  t: (key: string) => string
): string {
  if (rule.isSubscription && rule.serviceName) return rule.serviceName;
  if (rule.note) return rule.note;
  return category ? categoryLabel(category, t) : t('dashboard.categories.other');
}

/**
 * Tekrarlayan kural satırı (ListGroup içinde): ikon + ad (+ Abonelik rozeti) + sıklık hapı ve
 * özet, sağda işaretli tutar + sonraki tekrar.
 */
export function RecurringRuleItem({ rule, category, locale, onPress }: RecurringRuleItemProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const income = rule.kind === 'income';
  const next = rule.active ? nextOccurrenceDate(rule) : null;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceContainer }]}
    >
      {rule.isSubscription && rule.iconKey ? (
        <ServiceIcon iconKey={rule.iconKey} size={40} />
      ) : (
        <CategoryIcon icon={category?.icon ?? 'repeat'} category={category} size={40} />
      )}
      <View style={styles.texts}>
        <View style={styles.titleLine}>
          <Text variant="labelMd" numberOfLines={1} style={styles.title}>
            {recurringRuleTitle(rule, category, t)}
          </Text>
          {rule.isSubscription ? (
            <View style={[styles.pill, { backgroundColor: colors.primaryContainer }]}>
              <Text variant="labelSm" style={{ color: colors.onPrimaryContainer }}>
                {t('recurring.subscriptionBadge', { defaultValue: 'Abonelik' })}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.metaLine}>
          <View style={[styles.pill, { backgroundColor: colors.surfaceContainer }]}>
            <Text variant="labelSm">{t(FREQ_KEY[rule.frequency])}</Text>
          </View>
          <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1} style={styles.meta}>
            {describeRecurrence(rule, t)}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        <AmountText
          amount={income ? rule.amount : -rule.amount}
          currency={rule.currency}
          locale={locale}
          size={15}
          signed
          color={income ? colors.secondary : colors.onSurface}
        />
        {next ? (
          <Text variant="labelSm" color="onSurfaceVariant" style={styles.next} numberOfLines={1}>
            {t('subscriptions.nextShort')}: {formatRelativeFuture(next, locale)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  meta: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  right: {
    alignItems: 'flex-end',
    gap: spacing.xs,
    flexShrink: 0,
  },
  next: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
  },
});
