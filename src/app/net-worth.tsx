import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { NAV_ROW_INSET, NavRow } from '@/components/planning/NavRow';
import { ValueRow } from '@/components/planning/ValueRow';
import { AmountText } from '@/components/ui/AmountText';
import { CombinedTotalUpsell, CurrencyTotalLines } from '@/components/CurrencyTotalLines';
import { CurrencySelector } from '@/components/CurrencySelector';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoButton } from '@/components/ui/InfoButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useCurrencyOptions } from '@/hooks/useCurrencyOptions';
import { useFxRates } from '@/hooks/useFxRates';
import { useReportingCurrency, usePlanningData } from '@/hooks/usePlanning';
import { formatAbsoluteDate, formatCurrency, formatCurrencyWhole, fromISODate } from '@/lib/format';
import { fromCents } from '@/lib/money';
import {
  combineHistory,
  combineNetWorth,
  computeNetWorth,
  netWorthHistory,
  type NetWorthPoint,
} from '@/lib/netWorth';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';
import { PremiumLockedPanel, useRequirePremium } from '@/components/premium/PremiumGate';
import { useEntitlement } from '@/lib/entitlements';
import { useRouter } from '@/lib/navigation';

const MONTHS = 6;

/**
 * Net varlık (para birimi başına): varlıklar (artı bakiyeler + alacaklar) − yükümlülükler
 * (eksi bakiyeler + gelecek taksitler + borçlar). Son 6 ay hareketlerden yeniden hesaplanır.
 */
export default function NetWorthScreen() {
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const reporting = useReportingCurrency();
  const { accounts, flows, plans, transactions, debts, debtPayments, isLoading } =
    usePlanningData();

  const input = useMemo(
    () => ({ accounts, flows, plans, transactions, debts, payments: debtPayments }),
    [accounts, flows, plans, transactions, debts, debtPayments]
  );
  const lines = useMemo(() => computeNetWorth(input), [input]);
  const currencies = lines.map((l) => l.currency);
  const multi = currencies.length > 1;
  // Seçici ortak kaynaktan (hesaplar, işlemler, kayıtlar); veri satırları computeNetWorth'ten.
  const options = useCurrencyOptions(lines);
  // ALL: tüm para birimleri raporlama para biriminde, güncel ECB kuruyla yaklaşık toplam.
  // Ana sayfa, analiz ve aboneliklerle ortak görünüm para birimi: bir ekranda seçilen diğerlerinde de geçerli.
  const viewCurrency = useAppStore((s) => s.viewCurrency);
  const setPicked = useAppStore((s) => s.setViewCurrency);
  const picked = viewCurrency;
  // Premium: kurla çevrilmiş toplam ve 6 aylık geçmiş grafiği.
  const fxAllowed = useEntitlement('fx.convertedTotals');
  const historyAllowed = useEntitlement('finance.netWorthHistory');
  const requireFx = useRequirePremium('fx.convertedTotals');
  // Tümü: Premium'da güncel kurla tek toplam (≈); ücretsizde para birimi başına ayrı netler.
  const all = picked === 'ALL' && multi && fxAllowed;
  const split = picked === 'ALL' && multi && !fxAllowed;
  const fx = useFxRates(multi && fxAllowed);
  const currency: Currency = all
    ? reporting
    : picked && picked !== 'ALL' && options.includes(picked)
      ? picked
      : currencies.includes(reporting)
        ? reporting
        : (currencies[0] ?? reporting);
  const combined = useMemo(
    () => (all && fx.data ? combineNetWorth(lines, currency, fx.data) : null),
    [all, fx.data, lines, currency]
  );
  const line = all ? combined?.line : lines.find((l) => l.currency === currency);
  const history = useMemo(
    () =>
      all
        ? fx.data
          ? combineHistory(
              currencies.map((c) => ({ currency: c, points: netWorthHistory(input, c, MONTHS) })),
              currency,
              fx.data
            )
          : []
        : netWorthHistory(input, currency, MONTHS),
    // currencies dizisi her render'da yeni; içeriği lines'tan türer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, fx.data, input, lines, currency]
  );
  // Kurla çevrilmiş (≈) tutarlar kuruşsuz gösterilir; değerin kendisi yuvarlanmaz.
  const money = (c: number) => (all ? formatCurrencyWhole : formatCurrency)(fromCents(c), currency, locale);

  const prev = history.length >= 2 ? history[history.length - 2].netCents : null;
  const change = line && prev != null ? line.netCents - prev : null;

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t('netWorth.title')} />
        <View style={styles.content}>
          {options.length > 1 ? (
            // Diğer ekranlarla aynı para birimi seçicisi (segmentli, "Tümü" sonda, Premium kilidi aynı).
            <CurrencySelector options={options} value={all || split ? 'ALL' : currency} onChange={setPicked} />
          ) : null}

          {(isLoading && accounts.length === 0) || (all && !fx.data && fx.isLoading) ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : split ? (
            // Ücretsiz "Tümü": her para biriminin neti ayrı; ayrıntı için tek para birimi seçilir.
            <View style={[styles.hero, { backgroundColor: colors.hero }]}>
              <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                {t('netWorth.net')}
              </Text>
              <CurrencyTotalLines
                lines={lines.map((l) => ({ currency: l.currency, amount: fromCents(l.netCents) }))}
                locale={locale}
                size={36}
              />
              <CombinedTotalUpsell onPress={() => void requireFx()} />
            </View>
          ) : !line ? (
            <EmptyState icon="trending-up" body={t(all ? 'netWorth.fxUnavailable' : 'netWorth.empty')} />
          ) : (
            <>
              <View style={[styles.hero, { backgroundColor: colors.hero }]}>
                <View style={styles.heroLabel}>
                  <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                    {all ? `${t('netWorth.net')}, ≈ ${currency}` : `${t('netWorth.net')}, ${currency}`}
                  </Text>
                  <InfoButton
                    title={t('netWorth.net')}
                    body={
                      all && fx.data
                        ? `${t('netWorth.info')}\n\n${t('netWorth.fxNote', { date: formatAbsoluteDate(fx.data.date, locale) })}. ${t('netWorth.fxHistoryNote')}`
                        : multi
                          ? `${t('netWorth.info')} ${t('netWorth.perCurrency')}`
                          : t('netWorth.info')
                    }
                    color={colors.onHeroVariant}
                    style={styles.heroInfo}
                  />
                </View>
                <AmountText
                  amount={fromCents(line.netCents)}
                  currency={currency}
                  locale={locale}
                  size={44}
                  color={colors.onHero}
                  dimColor={colors.onHeroVariant}
                  hideDecimals={all}
                />
                {change != null ? (
                  <Text
                    variant="labelMd"
                    style={{ color: getTone(change >= 0 ? 'green' : 'coral', true).fg }}
                  >
                    {t(change >= 0 ? 'netWorth.changeUp' : 'netWorth.changeDown', {
                      amount: money(Math.abs(change)),
                    })}
                  </Text>
                ) : null}
              </View>

              {combined && combined.missing.length > 0 ? (
                <Text variant="labelSm" color="error" style={styles.footnote}>
                  {t('netWorth.fxMissing', { list: combined.missing.join(', ') })}
                </Text>
              ) : null}

              {historyAllowed ? (
                <HistoryChart points={history} currency={currency} locale={locale} />
              ) : (
                <PremiumLockedPanel feature="finance.netWorthHistory" />
              )}

              <ListGroup title={t('netWorth.assets')} titleVariant="small">
                <ValueRow
                  label={t('netWorth.accountAssets')}
                  value={money(line.accountAssetsCents)}
                />
                {line.receivableCents > 0 ? (
                  <ValueRow label={t('netWorth.receivables')} value={money(line.receivableCents)} />
                ) : null}
                <ValueRow
                  label={t('netWorth.totalAssets')}
                  value={money(line.assetsCents)}
                  emphasis
                  tone="green"
                />
              </ListGroup>

              <ListGroup title={t('netWorth.liabilities')} titleVariant="small">
                <ValueRow
                  label={t('netWorth.accountDebt')}
                  hint={t('netWorth.accountDebtHint')}
                  value={money(line.accountDebtCents)}
                />
                {line.installmentCents > 0 ? (
                  <ValueRow
                    label={t('netWorth.installments')}
                    value={money(line.installmentCents)}
                  />
                ) : null}
                {line.payableCents > 0 ? (
                  <ValueRow label={t('netWorth.payables')} value={money(line.payableCents)} />
                ) : null}
                <ValueRow
                  label={t('netWorth.totalLiabilities')}
                  value={money(line.liabilitiesCents)}
                  emphasis
                />
              </ListGroup>

              {/* "Her para birimi ayrı hesaplanır" ve kur açıklaması hero'daki (i)'de; ekranda tekrar yok. */}

              <ListGroup inset={NAV_ROW_INSET}>
                <NavRow
                  icon="users"
                  label={t('debts.title')}
                  onPress={() => router.push('/debts')}
                />
              </ListGroup>
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

/** Ay sonu net değer çubukları; sıfır çizgisinden yukarı (artı) / aşağı (eksi). */
function HistoryChart({
  points,
  currency,
  locale,
}: {
  points: NetWorthPoint[];
  currency: Currency;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const HEIGHT = 120;
  const max = Math.max(0, ...points.map((p) => p.netCents));
  const min = Math.min(0, ...points.map((p) => p.netCents));
  const range = max - min || 1;
  const zeroY = (max / range) * HEIGHT;
  const monthLabel = (iso: string) =>
    new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', { month: 'short' }).format(
      fromISODate(iso)
    );
  const summary = points
    .map((p) => `${monthLabel(p.date)} ${formatCurrency(fromCents(p.netCents), currency, locale)}`)
    .join(', ');

  return (
    <View
      style={[styles.chartCard, { backgroundColor: colors.surfaceContainerLowest }]}
      accessible
      accessibilityLabel={`${t('netWorth.history')}: ${summary}`}
    >
      <Text variant="labelMd" color="onSurfaceVariant">
        {t('netWorth.history')}
      </Text>
      <View style={[styles.chart, { height: HEIGHT }]}>
        <View style={[styles.zero, { top: zeroY, backgroundColor: colors.outlineVariant }]} />
        {points.map((p, i) => {
          const h = Math.max(2, (Math.abs(p.netCents) / range) * HEIGHT);
          const last = i === points.length - 1;
          const positive = p.netCents >= 0;
          return (
            <View key={p.date} style={styles.barSlot}>
              <View
                style={[
                  styles.bar,
                  {
                    height: h,
                    top: positive ? zeroY - h : zeroY,
                    backgroundColor: positive
                      ? last
                        ? colors.primary
                        : colors.surfaceContainerHigh
                      : colors.tertiary,
                  },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.labels}>
        {points.map((p, i) => (
          <Text
            key={p.date}
            variant="labelSm"
            color={i === points.length - 1 ? 'onSurface' : 'onSurfaceVariant'}
            style={styles.label}
          >
            {i === points.length - 1 ? t('netWorth.now') : monthLabel(p.date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  loading: { paddingVertical: spacing.stackLg, alignItems: 'center' },
  centered: { textAlign: 'center' },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  heroLabel: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  heroInfo: { marginVertical: -4 },
  chartCard: { borderRadius: radii.xl - 4, padding: spacing.lg, gap: spacing.md },
  chart: { flexDirection: 'row', gap: spacing.sm, position: 'relative' },
  zero: { position: 'absolute', left: 0, right: 0, height: 1 },
  barSlot: { flex: 1, position: 'relative' },
  bar: { position: 'absolute', left: 4, right: 4, borderRadius: 6 },
  labels: { flexDirection: 'row', gap: spacing.sm },
  label: { flex: 1, textAlign: 'center' },
  footnote: { paddingHorizontal: 4 },
});
