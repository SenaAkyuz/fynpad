import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ValueRow } from '@/components/planning/ValueRow';
import { AmountText } from '@/components/ui/AmountText';
import { Chip } from '@/components/ui/Chip';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useReportingCurrency, usePlanningData } from '@/hooks/usePlanning';
import { formatCurrency, fromISODate } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { computeNetWorth, netWorthHistory, type NetWorthPoint } from '@/lib/netWorth';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

const MONTHS = 6;

/**
 * Net varlık (para birimi başına): varlıklar (artı bakiyeler + alacaklar) − yükümlülükler
 * (eksi bakiyeler + gelecek taksitler + borçlar). Son 6 ay hareketlerden yeniden hesaplanır.
 */
export default function NetWorthScreen() {
  const { t } = useTranslation();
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
  const [picked, setPicked] = useState<Currency | null>(null);
  const currency =
    picked && currencies.includes(picked)
      ? picked
      : currencies.includes(reporting)
        ? reporting
        : (currencies[0] ?? reporting);
  const line = lines.find((l) => l.currency === currency);
  const history = useMemo(() => netWorthHistory(input, currency, MONTHS), [input, currency]);
  const money = (c: number) => formatCurrency(fromCents(c), currency, locale);

  const prev = history.length >= 2 ? history[history.length - 2].netCents : null;
  const change = line && prev != null ? line.netCents - prev : null;

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t('netWorth.title')} subtitle={t('netWorth.subtitle')} />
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

          {isLoading && accounts.length === 0 ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : !line ? (
            <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
              {t('netWorth.empty')}
            </Text>
          ) : (
            <>
              <View style={[styles.hero, { backgroundColor: colors.hero }]}>
                <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                  {`${t('netWorth.net')}, ${currency}`}
                </Text>
                <AmountText
                  amount={fromCents(line.netCents)}
                  currency={currency}
                  locale={locale}
                  size={44}
                  color={colors.onHero}
                  dimColor={colors.onHeroVariant}
                />
                {change != null ? (
                  <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                    {t(change >= 0 ? 'netWorth.changeUp' : 'netWorth.changeDown', {
                      amount: money(Math.abs(change)),
                    })}
                  </Text>
                ) : null}
              </View>

              <HistoryChart points={history} currency={currency} locale={locale} />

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

              <Text
                variant="labelSm"
                color="onSurfaceVariant"
                style={styles.footnote}
                onPress={() => router.push('/debts')}
              >
                {t('netWorth.footnote')}
              </Text>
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
  chips: { flexDirection: 'row', gap: spacing.sm },
  loading: { paddingVertical: spacing.stackLg, alignItems: 'center' },
  centered: { textAlign: 'center' },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  chartCard: { borderRadius: radii.xl - 4, padding: spacing.lg, gap: spacing.md },
  chart: { flexDirection: 'row', gap: spacing.sm, position: 'relative' },
  zero: { position: 'absolute', left: 0, right: 0, height: 1 },
  barSlot: { flex: 1, position: 'relative' },
  bar: { position: 'absolute', left: 4, right: 4, borderRadius: 6 },
  labels: { flexDirection: 'row', gap: spacing.sm },
  label: { flex: 1, textAlign: 'center' },
  footnote: { paddingHorizontal: 4 },
});
