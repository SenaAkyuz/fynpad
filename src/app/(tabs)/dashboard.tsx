import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabAdBand } from '@/components/ads/AdBanner';
import { CategoryBreakdown } from '@/components/dashboard/CategoryBreakdown';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { CombinedTotalUpsell, linesFor } from '@/components/CurrencyTotalLines';
import { CurrencySelector } from '@/components/CurrencySelector';
import { IncomeExpenseCards } from '@/components/dashboard/IncomeExpenseCards';
import { GoToCurrentLink, HeroPeriodNav, usePeriodControls } from '@/components/dashboard/PeriodControls';
import { RecentTransactionsList } from '@/components/dashboard/RecentTransactionsList';
import { TotalBalanceCard } from '@/components/dashboard/TotalBalanceCard';
import { Icon } from '@/components/ui/Icon';
import { InfoButton } from '@/components/ui/InfoButton';
import { SheetHandle, useCollapsingSheet } from '@/components/ui/CollapsingSheet';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { useSpendable } from '@/hooks/usePlanning';
import { useTransactions } from '@/hooks/useTransactions';
import { formatCurrency } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { getPeriodRange, getPreviousPeriod } from '@/lib/period';
import { useRequirePremium } from '@/components/premium/PremiumGate';
import { currencyInfo } from '@/components/ui/currencyNote';
import { useCurrencyView } from '@/hooks/useCurrencyView';
import { expenseByOtherCurrency, filterByCurrency } from '@/lib/currencyScope';
import { getBreakdown, getTotals } from '@/lib/transactions';
import { useAppStore } from '@/stores/useAppStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';
import { useRouter } from '@/lib/navigation';
import { netTrendPercent } from '@/lib/analytics';
import { isSetupDone, markSetupDone, shouldOfferSetup } from '@/lib/setup';
import { useProfile } from '@/hooks/useProfile';
import { useAuthStore } from '@/stores/useAuthStore';
import { EASE_OUT, MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export default function DashboardScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ad = useTabAdBand();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const locale = useAppStore((s) => s.locale);
  const filter = usePeriodStore((s) => s.filter);

  const range = useMemo(() => getPeriodRange(filter), [filter]);

  const { data: categories = [] } = useCategories();
  const { data: transactions = [], isLoading } = useTransactions(range);
  const prevRange = useMemo(() => getPeriodRange(getPreviousPeriod(filter)), [filter]);
  const { data: prevTransactions = [] } = useTransactions(prevRange);

  // İlk kurulum: yalnız yeni kayıt olmuş ve henüz işlemi olmayan kullanıcıya, bir kez.
  const uid = useAuthStore((s) => s.user?.id ?? null);
  const { data: profile } = useProfile();
  const profileCreatedAt = profile?.createdAt;
  const noTransactionsYet = !isLoading && transactions.length === 0 && prevTransactions.length === 0;
  useEffect(() => {
    if (!uid || !profileCreatedAt || !noTransactionsYet) return;
    let cancelled = false;
    void isSetupDone(uid).then((done) => {
      if (cancelled) return;
      if (shouldOfferSetup({ profileCreatedAt, transactionCount: 0, alreadyDone: done })) {
        void markSetupDone(uid);
        router.push('/setup');
      }
    });
    return () => {
      cancelled = true;
    };
    // router kimliği sabit değil; tetikleyici değildir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, profileCreatedAt, noTransactionsYet]);

  // Para birimi görünümü (hooks/useCurrencyView): her para biriminin toplamı ayrı; Premium'da
  // "Tümü" ana para biriminde, işlem tarihindeki ECB kuruyla.
  const cv = useCurrencyView(transactions, prevRange.from, range.to);
  const currency: Currency = cv.currency;
  const currencies = cv.options;
  const requireFx = useRequirePremium('fx.convertedTotals');
  const scoped = useMemo(() => cv.scope(transactions), [cv, transactions]);

  const totals = useMemo(() => getTotals(scoped, currency), [scoped, currency]);
  const breakdown = useMemo(
    () => getBreakdown(scoped, categories, currency),
    [scoped, categories, currency]
  );
  // Ücretsiz görünümde diğer para birimlerinin giderleri ayrı satırda (sessizce dışarıda kalmaz).
  const otherSpend = useMemo(
    () => (cv.view === 'ALL' ? [] : expenseByOtherCurrency(transactions, currency)),
    [cv.view, transactions, currency]
  );
  // Son işlemler de seçili para birimi kapsamında; "Tümü"nde (kurla çevrili) hepsi, orijinal tutarla.
  const recent = useMemo(
    () =>
      (cv.view === 'ALL' ? transactions : filterByCurrency(transactions, currency)).slice(0, 10),
    [cv.view, transactions, currency]
  );

  // Gerçek trend: bu dönemin neti, bir önceki eşit dönemin netine göre (% değişim). Önceki dönem
  // neti 0 ise (veri yok) yüzde anlamsızdır → çip gizlenir.
  // Günlük harcanabilir (Planlama): ana sayfada yalnızca tek satır; dökümü /planning'de.
  const { value: safe, isLoading: safeLoading } = useSpendable(currency);

  const prevNet = useMemo(
    () => getTotals(cv.scope(prevTransactions), currency).net,
    [cv, prevTransactions, currency]
  );
  const trendPercent = netTrendPercent(totals.net, prevNet);
  const hasTransactions = transactions.length > 0;
  const hasCurrencyTransactions =
    cv.view === 'ALL' ? hasTransactions : filterByCurrency(scoped, currency).length > 0;
  // "Tümü" (ücretsiz): toplamlar para birimi başına ayrı, çevrilmeden.
  const netLines = useMemo(
    () => (cv.split ? linesFor(transactions, currencies, currency, (xs, c) => getTotals(xs, c).net) : undefined),
    [cv.split, transactions, currencies, currency]
  );
  const flowLines = useMemo(
    () =>
      netLines?.map((l) => {
        const tot = getTotals(transactions, l.currency);
        return { currency: l.currency, income: tot.income, expense: tot.expense };
      }),
    [netLines, transactions]
  );

  const trendKey = filter.type === 'custom' ? 'custom' : filter.type;

  const period = usePeriodControls();
  // "Bugün harcanabilir" bugünkü bakiyelerle, tek para biriminde hesaplanır: yalnızca güncel
  // gün/ay görünümünde ve tek para birimi seçiliyken anlamlıdır; diğer görünümlerde gizlenir.
  const showSafe =
    (safe != null || (hasTransactions && !safeLoading)) &&
    cv.view !== 'ALL' &&
    period.isCurrent &&
    (filter.type === 'month' || filter.type === 'day');

  // Koyu hero durum çubuğunun altına uzanır → bu sekme odaktayken açık (light) durum çubuğu.
  // Sekmeler mount'ta kaldığı için yalnızca odaktayken render edilir; çıkınca kök ayarına döner.
  useScreenStatusBar('light');
  // Kâğıt sayfa yukarı kaydırılınca hero'nun üstüne biner; tutamaç açar/kapatır.
  const sheet = useCollapsingSheet({ topInset: insets.top, sheetRadius: SHEET_RADIUS });

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>

      <Animated.ScrollView
        {...sheet.scrollProps}
        style={styles.flex}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: ad.contentPaddingBottom }]}
        showsVerticalScrollIndicator={false}
      >
        {/* HERO — koyu, durum çubuğunun altına uzanır. */}
        <View
          onLayout={sheet.onHeroLayout}
          style={[styles.hero, { backgroundColor: colors.hero, paddingTop: insets.top }]}
        >
          {/* iOS'ta yukarı çekince (bounce) üstte kâğıt rengi görünmesin. */}
          <View style={[styles.heroOverscroll, { backgroundColor: colors.hero }]} pointerEvents="none" />
          <Animated.View style={sheet.heroContentStyle}>
          <OfflineBanner />
          <View style={styles.heroInner}>
            <DashboardHeader />

            <View style={styles.balance}>
              <TotalBalanceCard
                balance={totals.net}
                currency={currency}
                approx={cv.fx.approx}
                status={cv.fx.complete ? 'ready' : cv.fx.loading ? 'loading' : 'failed'}
                locale={locale}
                trendPercent={trendPercent ?? 0}
                trendLabel={t(`dashboard.trend.${trendKey}`)}
                showTrend={!cv.split && hasCurrencyTransactions && trendPercent !== null}
                periodNav={<HeroPeriodNav controls={period} />}
                lines={netLines}
                footer={cv.split ? <CombinedTotalUpsell onPress={() => void requireFx()} /> : null}
                accessory={
                  <CurrencySelector tone="hero" options={currencies} value={cv.view} onChange={cv.setView} />
                }
              />
            </View>

            {/* Bağlantılar tek satırda: geçmiş dönemde "Bu aya dön" de buraya girer; ayrı satır açılıp
                altındaki düzen aşağı kaymaz. */}
            <View style={styles.heroLinks}>
              <GoToCurrentLink controls={period} tone="hero" />
              {showSafe ? (
                <View style={styles.safeLink}>
                  <MotionPressable scaleTo={PRESS_SCALE.card}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/planning', params: { currency } })}
                    hitSlop={{ top: 14, bottom: 14, left: 8, right: 4 }}
                    style={({ pressed }) => [styles.accountsLink, pressed && styles.accountsLinkPressed]}
                  >
                    <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                      {/* Hesaplarda para görünmüyorsa tutarsız bağlantı: Planlama bakiye girmeye yönlendirir. */}
                      {safe
                        ? t('planning.link', {
                            amount: formatCurrency(fromCents(Math.max(0, safe.todayLeftCents)), currency, locale),
                          })
                        : t('planning.todayLeft')}
                    </Text>
                    <Icon name="chevron-right" size={14} color={colors.onHeroVariant} strokeWidth={2} />
                  </MotionPressable>
                  {/* Tutarın neye göre hesaplandığı (elindeki para) yalnız (i) içinde. */}
                  <InfoButton
                    title={t('planning.todayLeft')}
                    body={t('planning.todayInfo')}
                    color={colors.onHeroVariant}
                    size={13}
                  />
                </View>
              ) : null}
              <MotionPressable scaleTo={PRESS_SCALE.card}
                accessibilityRole="button"
                onPress={() => router.push('/accounts')}
                hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
                style={({ pressed }) => [styles.accountsLink, pressed && styles.accountsLinkPressed]}
              >
                <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                  {t('accounts.link')}
                </Text>
                <Icon name="chevron-right" size={14} color={colors.onHeroVariant} strokeWidth={2} />
              </MotionPressable>
            </View>

            <View style={styles.segment}>
              <SegmentedControl
                tone="hero"
                options={period.options}
                value={period.filter.type}
                onChange={period.onChangeType}
              />
            </View>

            <IncomeExpenseCards
              income={totals.income}
              expense={totals.expense}
              currency={currency}
              locale={locale}
              unknown={!cv.fx.complete}
              lines={flowLines}
            />
          </View>
          </Animated.View>
        </View>

        {/* KÂĞIT SAYFA — hero'nun altına biner. */}
        <View style={[styles.sheet, sheet.sheetMinHeight, { backgroundColor: colors.background }]}>
          <SheetHandle onPress={sheet.toggle} expanded={sheet.expanded} />

          {/* İlk açılışta kâğıt sayfa içeriği kısa bir yükselişle gelir (yalnız bir kez: sekme canlı kalır). */}
          <Animated.View
            style={styles.sheetInner}
            entering={reduceMotion ? undefined : FadeInDown.duration(320).easing(EASE_OUT).withInitialValues({ transform: [{ translateY: 14 }] })}
          >
            {/* Kur eksikken dağılım da eksik olur: toplam gibi gizlenir. */}
            {cv.fx.complete && !cv.split ? (
            <CategoryBreakdown
              segments={breakdown.segments}
              total={breakdown.total}
              currency={currency}
              locale={locale}
              // (i) yalnızca gerçekten dışarıda kalan işlem ya da kurla çevrim varsa çizilir
              // (bkz. lib/currencyScope.ts); tutarlar (i) içinde satır satır.
              currencyInfo={currencyInfo({ t, fx: cv.fx, otherSpend, locale, currency })}
            />
            ) : null}

            {isLoading && !hasTransactions ? (
              <View style={styles.loading}>
                <Spinner />
              </View>
            ) : hasTransactions ? (
              <RecentTransactionsList
                items={recent}
                categories={categories}
                locale={locale}
                // Seçili para biriminde işlem yoksa boş kart bunu söyler ("Tümü" bağlantısı kalır).
                emptyText={
                  hasCurrencyTransactions
                    ? undefined
                    : t('dashboard.noCurrencyTransactions', { currency })
                }
              />
            ) : (
              <DashboardEmptyState onAdd={() => router.push('/quick-add')} />
            )}
          </Animated.View>
        </View>

        {period.pickerModal}
      </Animated.ScrollView>

      {/* Durum çubuğu şeridi: sayfa yukarı kaydırıldığında açık saat/pil ikonları kâğıt zeminde
          kaybolmasın diye durum çubuğunun arkası her zaman koyu kalır. */}
      <View
        pointerEvents="none"
        style={[styles.statusStrip, { height: insets.top, backgroundColor: colors.hero }]}
      />

      {/* Reklam bandı: alt menünün üstünde sabit (scroll dışında). */}
      {ad.band}
    </View>
  );
}

/** İlk açılış / hiç işlem yokken friendly empty state → tap ile Quick Add. */
function DashboardEmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityHint={t('quickAdd.title')}
      onPress={onAdd}
      style={({ pressed }) => [
        styles.empty,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.emptyIcon, { backgroundColor: colors.accent }]}>
        <Icon name="plus" size={26} color={colors.onAccent} strokeWidth={2.5} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>{t('dashboard.emptyState.title')}</Text>
    </MotionPressable>
  );
}

const SHEET_RADIUS = 28;
const CONTENT_MAX_WIDTH = 600;

const styles = StyleSheet.create({
  heroLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 16,
    rowGap: 6,
    marginTop: 10,
  },
  safeLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  accountsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  accountsLinkPressed: { opacity: 0.6 },
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0 },
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  hero: {
    paddingBottom: 22 + SHEET_RADIUS,
  },
  heroOverscroll: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -1000,
    height: 1000,
  },
  heroInner: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: spacing.sm,
  },
  balance: {
    marginTop: 30,
  },
  segment: {
    marginTop: 22,
    marginBottom: spacing.md,
  },
  sheet: {
    flexGrow: 1,
    marginTop: -SHEET_RADIUS,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    paddingTop: 0,
  },
  sheetInner: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    gap: 26,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
