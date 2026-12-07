import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner } from '@/components/ads/AdBanner';
import { CurrencyScopeSelector } from '@/components/CurrencyScopeSelector';
import { AvgDailySpendCard } from '@/components/analytics/AvgDailySpendCard';
import { BudgetList } from '@/components/analytics/BudgetList';
import { CashFlowChart } from '@/components/analytics/CashFlowChart';
import { NetSavingsCard } from '@/components/analytics/NetSavingsCard';
import { TopCategoriesList } from '@/components/analytics/TopCategoriesList';
import { GoToCurrentLink, PeriodNav, usePeriodControls } from '@/components/dashboard/PeriodControls';
import { InsightsList } from '@/components/insights/InsightsList';
import { Chip } from '@/components/ui/Chip';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBudgets } from '@/hooks/useBudgets';
import { useCategories } from '@/hooks/useCategories';
import { useProfile } from '@/hooks/useProfile';
import { useTransactions } from '@/hooks/useTransactions';
import {
  avgDailySpend,
  cashFlowSeries,
  filterByExpenseType,
  topCategories,
  type ExpenseType,
} from '@/lib/analytics';
import { computeBudgetStatus, startOfMonthISO } from '@/lib/budgets';
import { getPeriodRange } from '@/lib/period';
import { distinctCurrencies, filterByCurrency, hasOtherCurrencies } from '@/lib/currencyScope';
import { getTotals } from '@/lib/transactions';
import { useAppStore } from '@/stores/useAppStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { spacing } from '@/theme/tokens';
import type { BudgetStatus, Currency } from '@/types';

/**
 * Detaylı Analitik (Part 8, brief 4.5). Takvim-bazlı dönem seçici (Gün/Ay/Yıl/Özel) tüm metrikleri günceller:
 * cash flow grafiği + net birikim + ortalama günlük harcama + en çok harcanan kategoriler +
 * kategori bütçeleri ("Over by $X" uyarılı). Tasarım: advanced_analytics_*.html.
 */
export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useAppStore((s) => s.locale);

  const filter = usePeriodStore((s) => s.filter);
  const [expenseType, setExpenseType] = useState<ExpenseType>('all');

  const range = useMemo(() => getPeriodRange(filter), [filter]);
  const { data: transactions = [], isLoading } = useTransactions(range);
  const { data: categories = [] } = useCategories();
  const { data: profile } = useProfile();
  const { data: budgets = [] } = useBudgets();

  // Bütçeler her zaman içinde bulunulan takvim ayına göre (period selector'dan bağımsız).
  const monthFrom = useMemo(() => startOfMonthISO(), []);
  const { data: monthTransactions = [] } = useTransactions({ from: monthFrom });

  const reportingCurrency = useAppStore((s) => s.reportingCurrency);
  const setReportingCurrency = useAppStore((s) => s.setReportingCurrency);
  const currency: Currency = reportingCurrency ?? profile?.defaultCurrency ?? 'TRY';

  // Seçici yalnızca kullanıcının birden fazla para biriminde işlemi varsa görünür (koşullu).
  const currencies = useMemo(() => distinctCurrencies(transactions), [transactions]);

  // Gider tipi filtresi gelir'i etkilemez (filterByExpenseType gelirleri korur):
  // net = gelir − filtreli gider, böylece Sabit/Değişken seçiminde net birikim güncellenir.
  // Tüm metrikler varsayılan para birimine filtreli (bkz. lib/currencyScope.ts).
  const totals = useMemo(
    () => getTotals(filterByExpenseType(transactions, expenseType), currency),
    [transactions, expenseType, currency]
  );
  const cashFlow = useMemo(
    () => cashFlowSeries(transactions, filter, currency, locale, expenseType),
    [transactions, filter, currency, locale, expenseType]
  );
  const avgDaily = useMemo(
    () => avgDailySpend(transactions, filter, currency, expenseType),
    [transactions, filter, currency, expenseType]
  );
  const topCats = useMemo(
    () => topCategories(transactions, currency, 5, expenseType),
    [transactions, currency, expenseType]
  );
  const hasExcludedCurrencies = useMemo(
    () => hasOtherCurrencies(transactions, currency),
    [transactions, currency]
  );
  const budgetStatuses = useMemo(
    () => budgets.map((b) => computeBudgetStatus(b, monthTransactions)),
    [budgets, monthTransactions]
  );

  const savingsRate = totals.income > 0 && totals.net > 0 ? totals.net / totals.income : null;
  const hasTransactions = transactions.length > 0;
  const hasCurrencyTransactions = filterByCurrency(transactions, currency).length > 0;

  const trendKey = filter.type === 'custom' ? 'custom' : filter.type;

  const period = usePeriodControls();
  const { width: windowWidth } = useWindowDimensions();
  // Çok dar telefonlarda (<360) iki özet kutucuğu alt alta; aksi hâlde yan yana.
  const tilesStacked = windowWidth < 360;

  const expenseTypeOptions: { value: ExpenseType; label: string }[] = [
    { value: 'all', label: t('analytics.expenseTypeFilter.all') },
    { value: 'fixed', label: t('analytics.expenseTypeFilter.fixed') },
    { value: 'variable', label: t('analytics.expenseTypeFilter.variable') },
  ];

  // Cash Flow başlığı filtreye göre değişir — kullanıcı aktif filtreyi hisseder.
  const cashFlowTitle =
    expenseType === 'fixed'
      ? t('analytics.cashFlowFixed')
      : expenseType === 'variable'
        ? t('analytics.cashFlowVariable')
        : t('analytics.cashFlow');

  const openAddBudget = () => router.push('/budget-edit');
  const openEditBudget = (status: BudgetStatus) =>
    router.push(`/budget-edit?id=${status.budget.id}`);

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(190, insets.bottom + 170) }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t('analytics.title')} subtitle={t('analytics.subtitle')} back={false} />

        <View style={styles.content}>
          <View style={styles.selectors}>
            <SegmentedControl options={period.options} value={period.filter.type} onChange={period.onChangeType} />
            <PeriodNav controls={period} />
            {!period.isCurrent ? (
              <View style={styles.today}>
                <GoToCurrentLink controls={period} />
              </View>
            ) : null}
            <CurrencyScopeSelector
              currencies={currencies}
              value={currency}
              onChange={(c) => void setReportingCurrency(c)}
            />
            <View style={styles.chips}>
              {expenseTypeOptions.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  selected={expenseType === o.value}
                  onPress={() => setExpenseType(o.value)}
                />
              ))}
            </View>
          </View>

          {/* Yalnızca gerçekten dışarıda kalan işlem varsa göster (bkz. lib/currencyScope.ts). */}
          {hasExcludedCurrencies ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.note}>
              {t('dashboard.currencyNote', { currency })}
            </Text>
          ) : null}

          {hasTransactions && !hasCurrencyTransactions ? (
            // Para birimi seçici üstte görünür olduğundan "Ayarlar'dan değiştir" ipucu kaldırıldı.
            <Text variant="bodyMd" color="onSurfaceVariant" style={styles.note}>
              {t('dashboard.noCurrencyTransactions', { currency })}
            </Text>
          ) : null}

          {isLoading && !hasTransactions ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : (
            <>
              <CashFlowChart data={cashFlow.buckets} height={190} title={cashFlowTitle} />

              <View style={[styles.tiles, tilesStacked && styles.tilesStacked]}>
                <NetSavingsCard
                  value={totals.net}
                  currency={currency}
                  locale={locale}
                  savingsRate={savingsRate}
                  style={tilesStacked ? undefined : styles.tile}
                />
                <AvgDailySpendCard
                  value={avgDaily}
                  currency={currency}
                  locale={locale}
                  periodLabel={t(`dashboard.trend.${trendKey}`)}
                  style={tilesStacked ? undefined : styles.tile}
                />
              </View>

              <View style={styles.section}>
                <SectionTitle title={t('analytics.topCategories')} />
                <TopCategoriesList
                  items={topCats}
                  categories={categories}
                  currency={currency}
                  locale={locale}
                />
              </View>
            </>
          )}

          <BudgetList
            budgets={budgetStatuses}
            categories={categories}
            locale={locale}
            onAddPress={openAddBudget}
            onItemPress={openEditBudget}
          />

          {/* Akıllı uyarılar — analytics'in son bölümü (brief 5/3). */}
          <InsightsList />
        </View>

        {period.pickerModal}
      </ScrollView>

      {/* Banner: tab bar'ın üstünde sabit (scroll dışında). */}
      <View style={[styles.adBanner, { bottom: insets.bottom + 80 }]} pointerEvents="box-none">
        <AdBanner />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: 22,
  },
  adBanner: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  selectors: {
    gap: spacing.md,
  },
  today: {
    alignItems: 'center',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  note: {
    paddingHorizontal: spacing.xs,
  },
  tiles: {
    flexDirection: 'row',
    gap: 10,
  },
  tilesStacked: {
    flexDirection: 'column',
  },
  tile: {
    flex: 1,
    minWidth: 0,
  },
  section: {
    gap: spacing.md,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
});
