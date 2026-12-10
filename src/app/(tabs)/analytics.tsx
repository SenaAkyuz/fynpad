import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { useTabAdBand } from '@/components/ads/AdBanner';
import { AvgDailySpendCard } from '@/components/analytics/AvgDailySpendCard';
import { BudgetList } from '@/components/analytics/BudgetList';
import { CashFlowChart } from '@/components/analytics/CashFlowChart';
import { HeroExpenseTypePills } from '@/components/analytics/HeroExpenseTypePills';
import { HeroStatTile, ON_INK_NEGATIVE, ON_INK_POSITIVE } from '@/components/analytics/HeroStatTile';
import { NetSavingsCard } from '@/components/analytics/NetSavingsCard';
import { TopCategoriesList } from '@/components/analytics/TopCategoriesList';
import { CombinedTotalUpsell, CurrencyTotalLines, linesFor } from '@/components/CurrencyTotalLines';
import { CurrencySelector } from '@/components/CurrencySelector';
import { GoToCurrentLink, HeroPeriodNav, usePeriodControls } from '@/components/dashboard/PeriodControls';
import { InsightsList } from '@/components/insights/InsightsList';
import { AmountText } from '@/components/ui/AmountText';
import { HeroScreen } from '@/components/ui/HeroScreen';
import { Icon } from '@/components/ui/Icon';
import { InfoButton } from '@/components/ui/InfoButton';
import { SectionTitle } from '@/components/ui/ListGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBudgets } from '@/hooks/useBudgets';
import { useCategories } from '@/hooks/useCategories';
import { useBudgetStatuses, useCurrencyView } from '@/hooks/useCurrencyView';
import { useRequirePremium } from '@/components/premium/PremiumGate';
import { currencyInfo } from '@/components/ui/currencyNote';
import { useTransactions } from '@/hooks/useTransactions';
import {
  avgDailySpend,
  cashFlowSeries,
  filterByExpenseType,
  topCategories,
  type ExpenseType,
} from '@/lib/analytics';
import { startOfMonthISO } from '@/lib/budgets';
import { getPeriodRange, getTodayPeriod } from '@/lib/period';
import { expenseByOtherCurrency, filterByCurrency } from '@/lib/currencyScope';
import { formatCurrency, formatCurrencyWhole } from '@/lib/format';
import { getTotals } from '@/lib/transactions';
import { useAppStore } from '@/stores/useAppStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { darkColors, radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { BudgetStatus, Currency } from '@/types';
import type { PeriodFilter } from '@/types/period';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Detaylı Analitik (Part 8, brief 4.5). Takvim-bazlı dönem seçici (Gün/Ay/Yıl/Özel) tüm metrikleri günceller.
 * Ana sayfa dili: koyu hero (başlık + gider tipi filtresi, toplam harcama, net çipi, nakit akışı çubukları,
 * dönem segmenti, gelir / birikim oranı / günlük ortalama karoları) + kâğıt sayfa (en çok harcanan
 * kategoriler, aylık bütçeler ızgarası, yatay akıllı uyarı kartları).
 */
export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const ad = useTabAdBand();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const locale = useAppStore((s) => s.locale);

  // Dönem ana sayfayla ortak (usePeriodStore). "Bütçeleri yönet" ise yalnızca bu ekranda bu aya
  // geçer (yerel dönem): ana sayfanın dönemi değişmez. Yerel dönem, alındığı andaki ortak döneme
  // bağlıdır; ortak dönem herhangi bir yerden (ana sayfa, gün dönümü) değişirse kendiliğinden düşer.
  // Bu ekranda dönem değiştirilince yeni dönem yerel dönemden hesaplanıp ortak store'a yazılır.
  const storeFilter = usePeriodStore((s) => s.filter);
  const [localPeriod, setLocalPeriod] = useState<{ filter: PeriodFilter; base: PeriodFilter } | null>(
    null
  );
  const period = usePeriodControls(
    localPeriod && localPeriod.base === storeFilter
      ? { filter: localPeriod.filter, clear: () => setLocalPeriod(null) }
      : null
  );
  const filter = period.filter;
  const [expenseType, setExpenseType] = useState<ExpenseType>('all');

  const range = useMemo(() => getPeriodRange(filter), [filter]);
  const { data: transactions = [], isLoading } = useTransactions(range);
  const { data: categories = [] } = useCategories();
  const { data: budgets = [] } = useBudgets();

  // Bütçeler her zaman içinde bulunulan takvim ayına göre (period selector'dan bağımsız).
  // Her render'da hesaplanır (ucuz string): memo'lansaydı ay dönümünde geçen ay takılı kalırdı.
  const monthFrom = startOfMonthISO();
  const { data: monthTransactions = [] } = useTransactions({ from: monthFrom });

  // Para birimi görünümü ana sayfayla ortak (hooks/useCurrencyView): para birimi başına ayrı
  // toplam; Premium'da "Tümü" işlem tarihindeki ECB kuruyla ana para biriminde.
  const cv = useCurrencyView(transactions, range.from, range.to);
  const currency: Currency = cv.currency;
  const currencies = cv.options;
  const requireFx = useRequirePremium('fx.convertedTotals');
  const scoped = useMemo(() => cv.scope(transactions), [cv, transactions]);

  // Gider tipi filtresi yalnızca gider metriklerini daraltır (toplam harcama, nakit akışı, günlük
  // ortalama, kategoriler). Net ve birikim oranı her zaman gelir − TÜM giderlerdir: "Sabit"
  // seçiliyken gelir − yalnızca sabit gider "net" diye gösterilmez.
  // Tüm metrikler varsayılan para birimine filtreli (bkz. lib/currencyScope.ts).
  const totals = useMemo(
    () => getTotals(filterByExpenseType(scoped, expenseType), currency),
    [scoped, expenseType, currency]
  );
  const periodTotals = useMemo(() => getTotals(scoped, currency), [scoped, currency]);
  const cashFlow = useMemo(
    () => cashFlowSeries(scoped, filter, currency, locale, expenseType),
    [scoped, filter, currency, locale, expenseType]
  );
  const avgDaily = useMemo(
    () => avgDailySpend(scoped, filter, currency, expenseType),
    [scoped, filter, currency, expenseType]
  );
  const topCats = useMemo(
    () => topCategories(scoped, currency, 5, expenseType),
    [scoped, currency, expenseType]
  );
  const otherSpend = useMemo(
    () => (cv.view === 'ALL' ? [] : expenseByOtherCurrency(transactions, currency)),
    [cv.view, transactions, currency]
  );
  // Para birimi kapsamı: bilgi "Toplam harcama" yanındaki (i) içinde; kur hatası görünür uyarı.
  const fxInfo = currencyInfo({ t, fx: cv.fx, otherSpend, locale, currency });
  // "Tümü"nde kur gelmeden/eksikken toplamlar eksik olur: hiçbiri gösterilmez (yanlış toplam yok).
  const known = cv.fx.complete;
  // Bütçeler kendi para biriminde; Premium'da diğer para birimlerindeki harcama da işlem tarihindeki
  // kurla bütçeye sayılır (hooks/useCurrencyView → useBudgetStatuses).
  const allBudgetStatuses = useBudgetStatuses(budgets, monthTransactions, monthFrom);
  // Ekranın geri kalanı gibi bütçeler de seçili para birimini izler; "Tümü" hepsini gösterir.
  const budgetStatuses = useMemo(
    () =>
      cv.view === 'ALL'
        ? allBudgetStatuses
        : allBudgetStatuses.filter((s) => s.budget.currency === currency),
    [allBudgetStatuses, cv.view, currency]
  );

  const savingsRate =
    periodTotals.income > 0 && periodTotals.net > 0 ? periodTotals.net / periodTotals.income : null;
  const hasTransactions = transactions.length > 0;
  const hasCurrencyTransactions =
    cv.view === 'ALL' ? hasTransactions : filterByCurrency(scoped, currency).length > 0;
  // "Tümü" (ücretsiz): toplamlar para birimi başına ayrı, çevrilmeden.
  const expenseLines = useMemo(
    () =>
      cv.split
        ? linesFor(transactions, currencies, currency, (xs, c) =>
            getTotals(filterByExpenseType(xs, expenseType), c).expense
          )
        : undefined,
    [cv.split, transactions, currencies, currency, expenseType]
  );
  const incomeLines = useMemo(
    () => expenseLines?.map((l) => ({ currency: l.currency, amount: getTotals(transactions, l.currency).income })),
    [expenseLines, transactions]
  );
  const netLines = useMemo(
    () => expenseLines?.map((l) => ({ currency: l.currency, amount: getTotals(transactions, l.currency).net })),
    [expenseLines, transactions]
  );

  const trendKey = filter.type === 'custom' ? 'custom' : filter.type;

  // Aylık bütçeler içinde bulunulan aya göre hesaplanır: yalnızca güncel ay/gün görünümünde
  // gösterilir (geçmiş bir aya bakarken bu ayın bütçesi görünmesin).
  const showBudgets = period.isCurrent && (filter.type === 'month' || filter.type === 'day');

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

  const openAddBudget = () =>
    router.push(cv.view === 'ALL' ? '/budget-edit' : `/budget-edit?currency=${currency}`);
  const openEditBudget = (status: BudgetStatus) =>
    router.push(`/budget-edit?id=${status.budget.id}`);

  // Hero çipi: dönemin net birikimi (işaretli), yeşil/kırmızı.
  const netPositive = periodTotals.net >= 0;
  const netColor = netPositive ? ON_INK_POSITIVE : ON_INK_NEGATIVE;
  const netText = t('analytics.netChip', {
    amount: `${netPositive ? '+' : '−'}${(cv.combined ? formatCurrencyWhole : formatCurrency)(Math.abs(periodTotals.net), currency, locale)}`,
    defaultValue: '{{amount}} net',
  });
  const showChipRow = hasCurrencyTransactions || currencies.length > 1;

  const hero = (
    <>
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.heroTitle, { color: colors.onHero }]}>
          {t('analytics.title')}
        </Text>
        <HeroExpenseTypePills options={expenseTypeOptions} value={expenseType} onChange={setExpenseType} />
      </View>

      <View style={styles.labelRow}>
        <View style={styles.labelLeft}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <Text variant="labelMd" numberOfLines={1} style={[styles.heroLabel, { color: colors.onHeroVariant }]}>
            {t('analytics.totalSpending', { defaultValue: 'Toplam harcama' })}
            {cv.combined ? `, ≈ ${currency}` : ''}
          </Text>
          {fxInfo.tip ? <InfoButton {...fxInfo.tip} size={14} color={colors.onHeroVariant} /> : null}
        </View>
        <HeroPeriodNav controls={period} />
      </View>

      {expenseLines ? (
        <View style={styles.bigAmount}>
          <CurrencyTotalLines lines={expenseLines} locale={locale} size={40} />
          <CombinedTotalUpsell onPress={() => void requireFx()} />
        </View>
      ) : known ? (
        // Kurla çevrilmiş toplam yaklaşıktır: kuruş gösterilmez (değerin kendisi yuvarlanmaz).
        <AmountText
          amount={totals.expense}
          currency={currency}
          locale={locale}
          size={52}
          color={colors.onHero}
          dimColor={darkColors.outline}
          hideDecimals={cv.combined}
          style={styles.bigAmount}
        />
      ) : cv.fx.loading ? (
        <View
          accessible
          accessibilityLabel={t('currencies.fxLoading')}
          style={[styles.bigAmount, styles.skeleton, { backgroundColor: colors.heroContainer }]}
        />
      ) : (
        <View style={[styles.bigAmount, styles.unknownBlock]} accessibilityLiveRegion="polite">
          <Text style={[styles.unknownDash, { color: colors.onHeroVariant }]}>—</Text>
          <Text variant="caption" style={{ color: ON_INK_NEGATIVE }}>
            {t('currencies.fxFailedTotal')}
          </Text>
        </View>
      )}

      {showChipRow ? (
        <View style={styles.chipRow}>
          {hasCurrencyTransactions && known && !cv.split ? (
            <View
              style={[
                styles.chip,
                { backgroundColor: netPositive ? 'rgba(91, 214, 139, 0.14)' : 'rgba(255, 138, 126, 0.14)' },
              ]}
            >
              <Icon name={netPositive ? 'trending-up' : 'trending-down'} size={15} color={netColor} />
              <Text numberOfLines={1} style={[styles.chipText, { color: netColor }]}>
                {netText}
              </Text>
            </View>
          ) : (
            <View />
          )}
          <CurrencySelector tone="hero" options={currencies} value={cv.view} onChange={cv.setView} />
        </View>
      ) : null}

      {!period.isCurrent && !period.isCustom ? (
        <View style={styles.today}>
          <GoToCurrentLink controls={period} tone="hero" />
        </View>
      ) : null}

      {known && !cv.split && cashFlow.buckets.length > 1 ? (
        <View style={styles.chart}>
          <CashFlowChart data={cashFlow.buckets} height={84} title={cashFlowTitle} />
        </View>
      ) : null}

      <View style={styles.segment}>
        <SegmentedControl
          tone="hero"
          options={period.options}
          value={period.filter.type}
          onChange={period.onChangeType}
        />
      </View>

      {incomeLines && netLines ? (
        <View style={styles.tiles}>
          <HeroStatTile label={t('analytics.income')} dotColor={ON_INK_POSITIVE}>
            <CurrencyTotalLines lines={incomeLines} locale={locale} size={17} />
          </HeroStatTile>
          <HeroStatTile label={t('summary.net')}>
            <CurrencyTotalLines lines={netLines} locale={locale} size={17} signed />
          </HeroStatTile>
        </View>
      ) : known ? (
      <View style={styles.tiles}>
        <HeroStatTile label={t('analytics.income')} dotColor={ON_INK_POSITIVE}>
          <AmountText
            amount={totals.income}
            currency={currency}
            locale={locale}
            size={17}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
            hideDecimals
            shrinkToFit
          />
        </HeroStatTile>
        <NetSavingsCard
          value={periodTotals.net}
          currency={currency}
          locale={locale}
          savingsRate={savingsRate}
        />
        <AvgDailySpendCard
          value={avgDaily}
          currency={currency}
          locale={locale}
          periodLabel={t(`dashboard.trend.${trendKey}`)}
        />
      </View>
      ) : null}
    </>
  );

  return (
    <HeroScreen
      hero={hero}
      bottomPadding={ad.contentPaddingBottom}
      overlay={
        <>
          {/* Reklam bandı: alt menünün üstünde sabit (scroll dışında). */}
          {ad.band}
          {period.pickerModal}
        </>
      }
    >
      {/* Kur hatası hero'da tutarın yerinde söylenir; burada tekrar edilmez. */}
      {hasTransactions && !hasCurrencyTransactions ? (
        <View style={styles.notes}>
          {hasTransactions && !hasCurrencyTransactions ? (
            // Para birimi seçici hero'da görünür olduğundan "Ayarlar'dan değiştir" ipucu yok.
            <Text variant="bodyMd" color="onSurfaceVariant" style={styles.noteText}>
              {t('dashboard.noCurrencyTransactions', { currency })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {isLoading && !hasTransactions ? (
        <View style={styles.loading}>
          <Spinner />
        </View>
      ) : known && !cv.split ? (
        <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)} style={styles.section}>
          <SectionTitle title={t('analytics.topCategories')} />
          <TopCategoriesList
            items={topCats}
            categories={categories}
            currency={currency}
            locale={locale}
            approx={cv.combined}
          />
        </Animated.View>
      ) : null}

      {showBudgets ? (
        <BudgetList
          budgets={budgetStatuses}
          categories={categories}
          locale={locale}
          onAddPress={openAddBudget}
          onItemPress={openEditBudget}
        />
      ) : (
        // Diğer dönemlerde bütçe kartları yok; bütçelerin yönetildiği güncel aya tek satırlık geçiş.
        <MotionPressable scaleTo={PRESS_SCALE.card}
          accessibilityRole="button"
          onPress={() => setLocalPeriod({ filter: getTodayPeriod('month'), base: storeFilter })}
          hitSlop={8}
          style={({ pressed }) => [styles.budgetLink, pressed && styles.budgetLinkPressed]}
        >
          <Text variant="labelMd" style={styles.budgetLinkText}>
            {t('analytics.manageBudgets')}
          </Text>
          <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
        </MotionPressable>
      )}

      {/* Akıllı uyarılar — analytics'in son bölümü (brief 5/3). */}
      <InsightsList />
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  heroTitle: {
    flexShrink: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  labelRow: {
    marginTop: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  labelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroLabel: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 15,
    flexShrink: 1,
  },
  bigAmount: {
    marginTop: 10,
  },
  skeleton: { height: 56, width: '62%', borderRadius: 14 },
  unknownBlock: { minHeight: 56, justifyContent: 'center', gap: 2 },
  unknownDash: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 34, lineHeight: 38 },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 14,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    flexShrink: 1,
  },
  chipText: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 16,
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
  },
  today: {
    alignItems: 'flex-start',
    marginTop: spacing.md,
  },
  budgetLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
  },
  budgetLinkText: { flex: 1, fontSize: 15 },
  budgetLinkPressed: { opacity: 0.7 },
  chart: {
    marginTop: 24,
  },
  segment: {
    marginTop: 22,
    marginBottom: spacing.md,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  notes: {
    gap: spacing.sm,
    marginBottom: -10,
  },
  noteText: {
    flexShrink: 1,
    paddingHorizontal: 4,
  },
  section: {
    gap: spacing.md,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
});
