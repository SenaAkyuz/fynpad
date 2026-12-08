import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { NavRow } from '@/components/planning/NavRow';
import { PlannedItemRow } from '@/components/planning/PlannedItemRow';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Chip } from '@/components/ui/Chip';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { usePlanningData, useReportingCurrency, useUpcoming } from '@/hooks/usePlanning';
import { formatCurrency, toISODate } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { computeSafeToSpend } from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

const UPCOMING_DAYS = 14;

/**
 * Planlama: günlük harcanabilir tutar (para birimi başına), bu ayın dökümü, önümüzdeki
 * 14 günün planlı ödemeleri ve takvim/özet girişleri. Para birimleri asla toplanmaz.
 */
export default function PlanningScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const reporting = useReportingCurrency();
  const { budgets, transactions, rules, isLoading } = usePlanningData();
  const { data: categories = [] } = useCategories();
  const upcoming = useUpcoming(UPCOMING_DAYS);

  // Seçilebilir para birimleri: bu ay işlemi, bütçesi veya kuralı olanlar + raporlama birimi.
  const currencies = useMemo(() => {
    const ym = toISODate(new Date()).slice(0, 7);
    const set = new Set<Currency>([reporting]);
    for (const b of budgets) set.add(b.currency);
    for (const r of rules) if (r.active) set.add(r.currency);
    for (const tx of transactions) if (tx.date.startsWith(ym)) set.add(tx.currency);
    return Array.from(set);
  }, [budgets, rules, transactions, reporting]);
  const [picked, setPicked] = useState<Currency | null>(null);
  const currency = picked && currencies.includes(picked) ? picked : reporting;

  const safe = useMemo(
    () => computeSafeToSpend({ currency, budgets, transactions, rules }),
    [currency, budgets, transactions, rules]
  );
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const upcomingInCurrency = upcoming.filter((i) => i.currency === currency);
  const money = (cents: number) => formatCurrency(fromCents(cents), currency, locale);

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t('planning.title')} subtitle={t('planning.subtitle')} />

        <View style={styles.content}>
          {currencies.length > 1 ? (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {currencies.map((c) => (
                <Chip
                  key={c}
                  tone="filled"
                  label={c}
                  selected={c === currency}
                  onPress={() => setPicked(c)}
                />
              ))}
            </View>
          ) : null}

          {isLoading && transactions.length === 0 ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : safe ? (
            <>
              <View style={[styles.hero, { backgroundColor: colors.hero }]}>
                <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                  {t('planning.todayLeft')}
                </Text>
                <AmountText
                  amount={fromCents(Math.max(0, safe.todayLeftCents))}
                  currency={currency}
                  locale={locale}
                  size={44}
                  color={colors.onHero}
                  dimColor={colors.onHeroVariant}
                />
                <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                  {safe.monthLeftCents < 0
                    ? t('planning.overMonth', { amount: money(-safe.monthLeftCents) })
                    : safe.todayLeftCents < 0
                      ? t('planning.overToday', { amount: money(-safe.todayLeftCents) })
                      : t('planning.dailyAllowance', {
                          amount: money(safe.dailyAllowanceCents),
                          count: safe.daysLeft,
                        })}
                </Text>
              </View>

              <ListGroup title={t('planning.thisMonth')} titleVariant="small">
                <ValueRow
                  label={t(
                    safe.basis === 'budget' ? 'planning.budgetTotal' : 'planning.incomeTotal'
                  )}
                  value={money(safe.limitCents)}
                />
                <ValueRow
                  label={t('planning.spent')}
                  value={money(safe.spentBeforeTodayCents + safe.spentTodayCents)}
                />
                <ValueRow label={t('planning.upcoming')} value={money(safe.upcomingCents)} />
                <ValueRow
                  label={t('planning.monthLeft')}
                  value={money(safe.monthLeftCents)}
                  emphasis
                  negative={safe.monthLeftCents < 0}
                />
              </ListGroup>
              <Text variant="labelSm" color="onSurfaceVariant" style={styles.footnote}>
                {t(safe.basis === 'budget' ? 'planning.basisBudget' : 'planning.basisIncome')}
              </Text>
            </>
          ) : (
            <View style={[styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
              <CategoryIcon icon="target" tone="lime" size={48} />
              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
                {t('planning.emptySafe', { currency })}
              </Text>
              <Button
                label={t('planning.setBudget')}
                variant="secondary"
                onPress={() => router.push('/budget-edit')}
              />
            </View>
          )}

          <ListGroup
            title={t('planning.nextDays', { count: UPCOMING_DAYS })}
            titleVariant="small"
            inset={spacing.lg + 40 + spacing.md}
          >
            {upcomingInCurrency.length > 0 ? (
              upcomingInCurrency.map((item) => (
                <PlannedItemRow
                  key={`${item.type}-${item.type === 'rule' ? item.rule.id : item.account.id}-${item.date}`}
                  item={item}
                  category={
                    item.type === 'rule' ? categoryById.get(item.rule.categoryId) : undefined
                  }
                  locale={locale}
                />
              ))
            ) : (
              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.noneText}>
                {t('planning.noUpcoming')}
              </Text>
            )}
          </ListGroup>

          <ListGroup
            title={t('planning.more')}
            titleVariant="small"
            inset={spacing.lg + 40 + spacing.md}
          >
            <NavRow
              icon="calendar"
              tone="amber"
              label={t('planning.openCalendar')}
              onPress={() => router.push('/calendar')}
            />
            <NavRow
              icon="bar-chart"
              tone="sky"
              label={t('planning.openSummary')}
              onPress={() => router.push('/summary')}
            />
          </ListGroup>
        </View>
      </ScrollView>
    </Screen>
  );
}

function ValueRow({
  label,
  value,
  emphasis,
  negative,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  negative?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.valueRow} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text variant="bodyMd" style={styles.flex}>
        {label}
      </Text>
      <Text
        variant="labelMd"
        style={[
          styles.value,
          emphasis && styles.valueStrong,
          { color: negative ? colors.tertiary : colors.onSurface },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  chips: { flexDirection: 'row', gap: spacing.sm },
  loading: { paddingVertical: spacing.stackLg, alignItems: 'center' },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    gap: spacing.md,
  },
  flex: { flex: 1 },
  value: { fontVariant: ['tabular-nums'] },
  valueStrong: { fontSize: 16 },
  footnote: { marginTop: -spacing.sm, paddingHorizontal: 4 },
  empty: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: radii.xl - 4,
  },
  centered: { textAlign: 'center' },
  noneText: { paddingHorizontal: spacing.lg, paddingVertical: 16 },
});
