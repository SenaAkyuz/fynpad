import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { NAV_ROW_INSET, NavRow } from '@/components/planning/NavRow';
import { ValueRow } from '@/components/planning/ValueRow';
import { PlannedItemRow } from '@/components/planning/PlannedItemRow';
import { AmountText } from '@/components/ui/AmountText';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoButton } from '@/components/ui/InfoButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useCategories } from '@/hooks/useCategories';
import { usePlanningData, useReportingCurrency, useUpcoming } from '@/hooks/usePlanning';
import { formatCurrency, toISODate } from '@/lib/format';
import { fromCents } from '@/lib/money';
import {
  computeSafeToSpend,
  monthEndISO,
  plannedItemCategoryId,
  plannedItemKey,
  plannedItemsBetween,
  upcomingOutflowCents,
} from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';
import { useRouter } from '@/lib/navigation';

const UPCOMING_DAYS = 14;

/**
 * Planlama: günlük harcanabilir tutar (para birimi başına), bu ayın dökümü, önümüzdeki
 * 14 günün planlı ödemeleri ve takvim/özet girişleri. Para birimleri asla toplanmaz.
 */
export default function PlanningScreen() {
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const reporting = useReportingCurrency();
  const { budgets, transactions, rules, plans, plannedSources, isLoading } = usePlanningData();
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
  // Ana sayfa, analiz ve aboneliklerle ortak görünüm para birimi: bir ekranda seçilen diğerlerinde de geçerli.
  const viewCurrency = useAppStore((s) => s.viewCurrency);
  const setPicked = useAppStore((s) => s.setViewCurrency);
  const picked = viewCurrency && viewCurrency !== 'ALL' ? viewCurrency : null;
  const currency = picked && currencies.includes(picked) ? picked : reporting;

  const safe = useMemo(
    () => computeSafeToSpend({ currency, budgets, transactions, rules, plans }),
    [currency, budgets, transactions, rules, plans]
  );
  // Tüm gerçek yaklaşan ödemeler (kural/abonelik, taksit, kart son ödemesi, borç), günlük payla
  // aynı pencerede: yarından ay sonuna kadar. Günlük pay bunun yalnızca bir kısmını sayar.
  const todayISO = toISODate(new Date());
  const allUpcomingCents = useMemo(
    () =>
      upcomingOutflowCents(
        plannedItemsBetween({ ...plannedSources, fromISO: todayISO, toISO: monthEndISO() }),
        currency
      ),
    [plannedSources, todayISO, currency]
  );
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const upcomingInCurrency = upcoming.filter((i) => i.currency === currency);
  const money = (cents: number) => formatCurrency(fromCents(cents), currency, locale);

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t('planning.title')} />

        <View style={styles.content}>
          {currencies.length > 1 ? (
            // Abonelikler ve diğer ekranlardaki para birimi seçicisiyle aynı kontrol.
            <SegmentedControl
              tone="filter"
              options={currencies.map((c) => ({ value: c, label: c }))}
              value={currency}
              onChange={(v) => setPicked(v as typeof currency)}
            />
          ) : null}

          {isLoading && transactions.length === 0 ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : safe ? (
            <>
              <View style={[styles.hero, { backgroundColor: colors.hero }]}>
                <View style={styles.heroLabel}>
                  <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                    {t('planning.todayLeft')}
                  </Text>
                  {/* Hesap yöntemi (bütçe ya da gelir esaslı) ekranda paragraf değil, (i) içinde. */}
                  <InfoButton
                    title={t('planning.todayLeft')}
                    body={t(safe.basis === 'budget' ? 'planning.basisBudget' : 'planning.basisIncome')}
                    color={colors.onHeroVariant}
                    style={styles.heroInfo}
                  />
                </View>
                <AmountText
                  amount={fromCents(Math.max(0, safe.todayLeftCents))}
                  currency={currency}
                  locale={locale}
                  size={44}
                  color={colors.onHero}
                  dimColor={colors.onHeroVariant}
                />
                {/* Ayın ne kadarının kullanıldığı: harcanan + yaklaşan / üst sınır. Lime dolgu (Hedefler
                    hero'suyla aynı dil); aşımda kırmızı. Rakamlar aşağıdaki listede. */}
                {safe.limitCents > 0 ? (
                  <View
                    style={[styles.heroTrack, { backgroundColor: colors.heroContainer }]}
                    importantForAccessibility="no-hide-descendants"
                    accessibilityElementsHidden
                  >
                    <View
                      style={[
                        styles.heroFill,
                        {
                          width: `${Math.min(100, Math.max(3, ((safe.limitCents - safe.monthLeftCents) / safe.limitCents) * 100))}%`,
                          backgroundColor: safe.monthLeftCents < 0 ? colors.tertiary : colors.accent,
                        },
                      ]}
                    />
                  </View>
                ) : null}
                <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                  {safe.monthLeftCents < 0
                    ? t('planning.overMonth', { amount: money(-safe.monthLeftCents) })
                    : safe.todayLeftCents < 0
                      ? t('planning.overToday', { amount: money(-safe.todayLeftCents) })
                      : safe.spentTodayCents === 0
                        ? // Bugün harcama yokken günlük pay üstteki tutarın aynısı: tekrar yazılmaz.
                          t('planning.daysLeft', { count: safe.daysLeft })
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
                {/* Kapsam açıkça yazılır: bütçe modunda yalnızca bütçeli kategoriler. Yaklaşan
                    ödemelerin tümü ve hesaba giren kısmı aynı pencerede (ay sonuna kadar). */}
                <ValueRow
                  label={t('planning.spent')}
                  hint={safe.basis === 'budget' ? t('planning.hintBudgeted') : undefined}
                  value={money(safe.spentBeforeTodayCents + safe.spentTodayCents)}
                />
                <ValueRow
                  label={t('planning.upcomingAll')}
                  hint={t('planning.hintToMonthEnd')}
                  value={money(allUpcomingCents)}
                />
                <ValueRow
                  label={t(
                    safe.basis === 'budget' ? 'planning.upcomingInBudget' : 'planning.upcomingInCalc'
                  )}
                  hint={safe.basis === 'budget' ? undefined : t('planning.hintRecurringInstallments')}
                  value={money(safe.upcomingCents)}
                />
                <ValueRow
                  label={t('planning.monthLeft')}
                  value={money(safe.monthLeftCents)}
                  emphasis
                  negative={safe.monthLeftCents < 0}
                />
              </ListGroup>
              {/* Hesaba girmeyen gerçek harcama tutarı görünür kalır; neden sayılmadığı (i)'de. */}
              {safe.outsideSpentCents > 0 ? (
                <View style={styles.outsideRow}>
                  <Text variant="labelMd" color="onSurfaceVariant" style={styles.outsideLabel} numberOfLines={1}>
                    {t('planning.outsideBudgetLabel')}
                  </Text>
                  <InfoButton
                    title={t('planning.outsideBudgetLabel')}
                    body={t('planning.outsideBudget')}
                    size={14}
                  />
                  <Text variant="labelMd" color="onSurface" style={styles.outsideValue}>
                    {money(safe.outsideSpentCents)}
                  </Text>
                </View>
              ) : null}
            </>
          ) : (
            <EmptyState
              icon="target"
              body={t('planning.emptySafe', { currency })}
              action={{ label: t('planning.setBudget'), onPress: () => router.push('/budget-edit') }}
            />
          )}

          <ListGroup
            title={t('planning.nextDays', { count: UPCOMING_DAYS })}
            titleVariant="small"
            inset={spacing.lg + 40 + spacing.md}
          >
            {upcomingInCurrency.length > 0 ? (
              upcomingInCurrency.map((item) => (
                <PlannedItemRow
                  key={plannedItemKey(item)}
                  item={item}
                  category={categoryById.get(plannedItemCategoryId(item) ?? '')}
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
            inset={NAV_ROW_INSET}
          >
            <NavRow
              icon="calendar"
              label={t('planning.openCalendar')}
              onPress={() => router.push('/calendar')}
            />
            <NavRow
              icon="bar-chart"
              label={t('planning.openSummary')}
              onPress={() => router.push('/summary')}
            />
          </ListGroup>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outsideRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  outsideLabel: { flexShrink: 1 },
  outsideValue: { marginLeft: 'auto', fontVariant: ['tabular-nums'] },
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  loading: { paddingVertical: spacing.stackLg, alignItems: 'center' },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  heroTrack: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 10, marginBottom: 6 },
  heroFill: { height: '100%', borderRadius: 3 },
  heroLabel: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  heroInfo: { marginVertical: -4 },
  footnote: { marginTop: -spacing.sm, paddingHorizontal: 4 },
  noneText: { paddingHorizontal: spacing.lg, paddingVertical: 16 },
});
