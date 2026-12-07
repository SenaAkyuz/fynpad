import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner } from '@/components/ads/AdBanner';
import { CategoryBreakdown } from '@/components/dashboard/CategoryBreakdown';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { HeroCurrencyPills } from '@/components/dashboard/HeroCurrencyPills';
import { IncomeExpenseCards } from '@/components/dashboard/IncomeExpenseCards';
import { GoToCurrentLink, HeroPeriodNav, usePeriodControls } from '@/components/dashboard/PeriodControls';
import { RecentTransactionsList } from '@/components/dashboard/RecentTransactionsList';
import { TotalBalanceCard } from '@/components/dashboard/TotalBalanceCard';
import { Icon } from '@/components/ui/Icon';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { useProfile } from '@/hooks/useProfile';
import { useTransactions } from '@/hooks/useTransactions';
import { getPeriodRange } from '@/lib/period';
import { distinctCurrencies, filterByCurrency, hasOtherCurrencies } from '@/lib/currencyScope';
import { getBreakdown, getTotals } from '@/lib/transactions';
import { useAppStore } from '@/stores/useAppStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

export default function DashboardScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const filter = usePeriodStore((s) => s.filter);

  const range = useMemo(() => getPeriodRange(filter), [filter]);

  const { data: categories = [] } = useCategories();
  const { data: transactions = [], isLoading } = useTransactions(range);
  const { data: profile } = useProfile();

  const reportingCurrency = useAppStore((s) => s.reportingCurrency);
  const setReportingCurrency = useAppStore((s) => s.setReportingCurrency);
  const currency: Currency = reportingCurrency ?? profile?.defaultCurrency ?? 'TRY';

  // Seçici yalnızca kullanıcının birden fazla para biriminde işlemi varsa görünür (koşullu).
  const currencies = useMemo(() => distinctCurrencies(transactions), [transactions]);

  // Özetler YALNIZCA varsayılan para birimindeki işlemlerden hesaplanır (bkz. lib/currencyScope.ts).
  const totals = useMemo(() => getTotals(transactions, currency), [transactions, currency]);
  const breakdown = useMemo(
    () => getBreakdown(transactions, categories, currency),
    [transactions, categories, currency]
  );
  const hasExcludedCurrencies = useMemo(
    () => hasOtherCurrencies(transactions, currency),
    [transactions, currency]
  );
  const recent = useMemo(() => transactions.slice(0, 10), [transactions]);

  const trendPercent = totals.income > 0 ? (totals.net / totals.income) * 100 : 0;
  const hasTransactions = transactions.length > 0;
  const hasCurrencyTransactions = filterByCurrency(transactions, currency).length > 0;

  const trendKey = filter.type === 'custom' ? 'custom' : filter.type;

  const period = usePeriodControls();

  // Koyu hero durum çubuğunun altına uzanır → bu sekme odaktayken açık (light) durum çubuğu.
  // Sekmeler mount'ta kaldığı için yalnızca odaktayken render edilir; çıkınca kök ayarına döner.
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {focused ? <StatusBar style="light" /> : null}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(190, insets.bottom + 170) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* HERO — koyu, durum çubuğunun altına uzanır. */}
        <View style={[styles.hero, { backgroundColor: colors.hero, paddingTop: insets.top }]}>
          {/* iOS'ta yukarı çekince (bounce) üstte kâğıt rengi görünmesin. */}
          <View style={[styles.heroOverscroll, { backgroundColor: colors.hero }]} pointerEvents="none" />
          <OfflineBanner />
          <View style={styles.heroInner}>
            <DashboardHeader />

            <View style={styles.balance}>
              <TotalBalanceCard
                balance={totals.net}
                currency={currency}
                locale={locale}
                trendPercent={trendPercent}
                trendLabel={t(`dashboard.trend.${trendKey}`)}
                showTrend={hasCurrencyTransactions}
                periodNav={<HeroPeriodNav controls={period} />}
                accessory={
                  <HeroCurrencyPills
                    currencies={currencies}
                    value={currency}
                    onChange={(c) => void setReportingCurrency(c)}
                  />
                }
              />
            </View>

            {!period.isCurrent ? (
              <View style={styles.today}>
                <GoToCurrentLink controls={period} tone="hero" />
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

            <IncomeExpenseCards
              income={totals.income}
              expense={totals.expense}
              currency={currency}
              locale={locale}
            />
          </View>
        </View>

        {/* KÂĞIT SAYFA — hero'nun altına biner. */}
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.grabber, { backgroundColor: colors.outlineVariant }]} />

          <View style={styles.sheetInner}>
            <CategoryBreakdown
              segments={breakdown.segments}
              total={breakdown.total}
              currency={currency}
              locale={locale}
            />

            {/* Yalnızca gerçekten dışarıda kalan işlem varsa göster (bkz. lib/currencyScope.ts). */}
            {hasExcludedCurrencies ? (
              <Text variant="labelSm" color="onSurfaceVariant" style={styles.note}>
                {t('dashboard.currencyNote', { currency })}
              </Text>
            ) : null}

            {hasTransactions && !hasCurrencyTransactions ? (
              // Seçili para biriminde bu dönem veri yok. Para birimi seçici artık üstte görünür
              // olduğu için "Ayarlar'dan değiştir" ipucu kaldırıldı — net boş durum metni yeterli.
              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.note}>
                {t('dashboard.noCurrencyTransactions', { currency })}
              </Text>
            ) : null}

            {isLoading && !hasTransactions ? (
              <View style={styles.loading}>
                <Spinner />
              </View>
            ) : hasTransactions ? (
              <RecentTransactionsList items={recent} categories={categories} locale={locale} />
            ) : (
              <DashboardEmptyState onAdd={() => router.push('/quick-add')} />
            )}
          </View>
        </View>

        {period.pickerModal}
      </ScrollView>

      {/* Banner: tab bar'ın üstünde sabit (scroll dışında). */}
      <View style={[styles.adBanner, { bottom: insets.bottom + 80 }]} pointerEvents="box-none">
        <AdBanner />
      </View>
    </View>
  );
}

/** İlk açılış / hiç işlem yokken friendly empty state → tap ile Quick Add. */
function DashboardEmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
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
      <Text variant="labelMd" color="onSurfaceVariant" style={styles.emptyBody}>
        {t('dashboard.emptyState.subtitle')}
      </Text>
    </Pressable>
  );
}

const SHEET_RADIUS = 28;
const CONTENT_MAX_WIDTH = 600;

const styles = StyleSheet.create({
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
  today: {
    alignItems: 'flex-start',
    marginTop: spacing.md,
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
    paddingTop: 10,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
  },
  sheetInner: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: 22,
    gap: 22,
  },
  note: {
    paddingHorizontal: spacing.xs,
  },
  adBanner: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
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
  emptyBody: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
