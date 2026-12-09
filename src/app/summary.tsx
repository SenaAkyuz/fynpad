import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { accountIcon, accountName, accountTone } from '@/components/accounts/accountMeta';
import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useCategories } from '@/hooks/useCategories';
import { usePlanningData, useReportingCurrency } from '@/hooks/usePlanning';
import { categoryLabel } from '@/lib/categories';
import { distinctCurrencies } from '@/lib/currencyScope';
import { formatAbsoluteDate, formatCurrency, formatMonthYear, formatShortDate } from '@/lib/format';
import { fromCents } from '@/lib/money';
import {
  percentChange,
  summarize,
  summaryRange,
  type CurrencySummary,
  type SummaryPeriod,
} from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Account } from '@/types/account';
import type { Currency, Locale } from '@/types';
import { PremiumGate } from '@/components/premium/PremiumGate';

const TOP_CATEGORIES = 5;

/**
 * Haftalık / aylık finansal özet. Para birimi başına ayrı (asla toplanmaz); transferler
 * gelir/gider değildir, yalnızca sayısı bilgi olarak gösterilir. Önceki döneme göre değişim.
 */
/** Premium aracı: abonelik yoksa bilgi kartı gösterilir (kayıtlara erişim etkilenmez). */
export default function SummaryScreenRoute() {
  const { t } = useTranslation();
  return (
    <PremiumGate feature="planning.summaries" title={t('summary.title')}>
      <SummaryScreen />
    </PremiumGate>
  );
}

function SummaryScreen() {
  const params = useLocalSearchParams<{ period?: string }>();
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const reporting = useReportingCurrency();
  const { transactions, transfers, accounts } = usePlanningData();
  const { data: categories = [] } = useCategories();

  const [period, setPeriod] = useState<SummaryPeriod>(params.period === 'month' ? 'month' : 'week');
  // Bildirimden gelince tamamlanmış (önceki) dönem gösterilir; elle açılınca içinde bulunulan.
  const [offset, setOffset] = useState(params.period ? -1 : 0);
  // Ana sayfa, analiz ve aboneliklerle ortak görünüm para birimi: bir ekranda seçilen diğerlerinde de geçerli.
  const viewCurrency = useAppStore((s) => s.viewCurrency);
  const setPicked = useAppStore((s) => s.setViewCurrency);
  const picked = viewCurrency && viewCurrency !== 'ALL' ? viewCurrency : null;

  const range = useMemo(() => summaryRange(period, offset), [period, offset]);
  const prevRange = useMemo(() => summaryRange(period, offset - 1), [period, offset]);
  const current = useMemo(
    () => summarize({ transactions, transfers, accounts, ...range }),
    [transactions, transfers, accounts, range]
  );
  const previous = useMemo(
    () => summarize({ transactions, accounts, ...prevRange }),
    [transactions, accounts, prevRange]
  );

  // Son 6 dönemin gideri (seçili dönem dahil, gerçek kayıtlardan; transferler hariç).
  const trend = useMemo(
    () =>
      Array.from({ length: TREND_PERIODS }, (_, i) => {
        const r = summaryRange(period, offset - (TREND_PERIODS - 1 - i));
        return { from: r.from, all: summarize({ transactions, accounts, ...r }) };
      }),
    [transactions, accounts, period, offset]
  );

  // Seçenekler dönemden bağımsız: hesapların para birimleri + dönemdeki kayıtlar. Böylece haftalık
  // ve aylık görünümde aynı seçici durur; kaydı olmayan para biriminde de düzen değişmez (sıfırlar).
  const currencies = useMemo(
    () =>
      distinctCurrencies([
        ...current,
        ...accounts.filter((a) => !a.archivedAt).map((a) => ({ currency: a.currency })),
      ]),
    [current, accounts]
  );
  const currency =
    picked && currencies.includes(picked)
      ? picked
      : currencies.includes(reporting)
        ? reporting
        : (currencies[0] ?? reporting);
  const summary: CurrencySummary | null =
    current.find((s) => s.currency === currency) ??
    (currencies.includes(currency) ? emptySummary(currency) : null);
  const prev = previous.find((s) => s.currency === currency) ?? null;

  const rangeLabel =
    period === 'month'
      ? formatMonthYear(range.from.slice(0, 7), locale)
      : `${formatAbsoluteDate(range.from, locale)} – ${formatAbsoluteDate(range.to, locale)}`;

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t('summary.title')} />

        <View style={styles.content}>
          <SegmentedControl
            tone="filter"
            options={[
              { value: 'week', label: t('summary.weekly') },
              { value: 'month', label: t('summary.monthly') },
            ]}
            value={period}
            onChange={(v) => {
              setPeriod(v as SummaryPeriod);
              setOffset(0);
            }}
          />

          <View style={styles.periodRow}>
            <IconButton
              icon="chevron-left"
              size={44}
              accessibilityLabel={t('summary.previous')}
              onPress={() => setOffset((o) => o - 1)}
            />
            <Text variant="labelMd" accessibilityRole="header" style={styles.periodLabel}>
              {rangeLabel}
            </Text>
            <IconButton
              icon="chevron-right"
              size={44}
              disabled={offset >= 0}
              accessibilityLabel={t('summary.next')}
              onPress={() => setOffset((o) => Math.min(0, o + 1))}
            />
          </View>

          {currencies.length > 1 ? (
            // Planlama ve Abonelikler'le aynı para birimi seçicisi.
            <SegmentedControl
              tone="filter"
              options={currencies.map((c) => ({ value: c, label: c }))}
              value={currency}
              onChange={(v) => setPicked(v as typeof currency)}
            />
          ) : null}

          {summary ? (
            <>
              <View style={[styles.hero, { backgroundColor: colors.hero }]}>
                <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                  {t('summary.net')}
                </Text>
                <AmountText
                  amount={fromCents(summary.netCents)}
                  signed
                  currency={currency}
                  locale={locale}
                  size={40}
                  color={colors.onHero}
                  dimColor={colors.onHeroVariant}
                />
                <View style={styles.heroRow}>
                  <HeroStat
                    label={t('summary.income')}
                    cents={summary.incomeCents}
                    change={comparableChange(summary.incomeCents, prev?.incomeCents)}
                    currency={currency}
                    locale={locale}
                  />
                  <HeroStat
                    label={t('summary.expense')}
                    cents={summary.expenseCents}
                    change={comparableChange(summary.expenseCents, prev?.expenseCents)}
                    currency={currency}
                    locale={locale}
                  />
                </View>
              </View>

              <ExpenseTrend
                points={trend.map((p) => ({
                  from: p.from,
                  cents: p.all.find((s) => s.currency === currency)?.expenseCents ?? 0,
                }))}
                period={period}
                currency={currency}
                locale={locale}
              />

              {summary.topCategories.length > 0 ? (
                <ListGroup
                  title={t('summary.topCategories')}
                  titleVariant="small"
                  inset={spacing.lg + 40 + spacing.md}
                >
                  {summary.topCategories.slice(0, TOP_CATEGORIES).map((c) => {
                    const cat = categories.find((x) => x.id === c.categoryId);
                    const share = summary.expenseCents
                      ? Math.round((c.cents / summary.expenseCents) * 100)
                      : 0;
                    return (
                      <Row
                        key={c.categoryId}
                        icon={<CategoryIcon category={cat} size={40} />}
                        title={cat ? categoryLabel(cat, t) : t('summary.otherCategory')}
                        subtitle={t('summary.share', { percent: share })}
                        value={formatCurrency(fromCents(c.cents), currency, locale)}
                      />
                    );
                  })}
                </ListGroup>
              ) : null}

              <AccountsBlock
                summary={summary}
                accounts={accounts}
                currency={currency}
                locale={locale}
              />

              {/* Doğruluk notu yalnızca dönemde gerçekten transfer varken. */}
              {summary.transferCount > 0 ? (
                <Text variant="labelSm" color="onSurfaceVariant" style={styles.footnote}>
                  {t('summary.transfersNote', { count: summary.transferCount })}
                </Text>
              ) : null}
            </>
          ) : (
            <EmptyState icon="bar-chart" body={t('summary.empty')} />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const TREND_PERIODS = 6;

/**
 * Gider gidişatı: son 6 haftanın/ayın gideri, seçili dönem koyu. Yalnız en az iki dönemde gerçek
 * gider varsa çizilir (tek çubukla kıyas anlamsız). Net varlık grafiğiyle aynı çubuk dili.
 */
function ExpenseTrend({
  points,
  period,
  currency,
  locale,
}: {
  points: { from: string; cents: number }[];
  period: SummaryPeriod;
  currency: Currency;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (points.filter((p) => p.cents > 0).length < 2) return null;
  const HEIGHT = 96;
  const max = Math.max(...points.map((p) => p.cents)) || 1;
  const label = (iso: string) =>
    period === 'month'
      ? new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', { month: 'short' }).format(
          new Date(`${iso}T00:00:00`)
        )
      : formatShortDate(iso, locale);
  const title = t(period === 'month' ? 'summary.trendMonths' : 'summary.trendWeeks', { count: points.length });
  const a11y = points
    .map((p) => `${label(p.from)} ${formatCurrency(fromCents(p.cents), currency, locale)}`)
    .join(', ');

  return (
    <View
      style={[styles.trendCard, { backgroundColor: colors.surfaceContainerLowest }]}
      accessible
      accessibilityLabel={`${title}: ${a11y}`}
    >
      <Text variant="labelMd" color="onSurfaceVariant">
        {title}
      </Text>
      <View style={[styles.trendChart, { height: HEIGHT }]}>
        {points.map((p, i) => {
          const last = i === points.length - 1;
          return (
            <View key={p.from} style={styles.trendSlot}>
              <View
                style={[
                  styles.trendBar,
                  {
                    height: Math.max(2, (p.cents / max) * HEIGHT),
                    backgroundColor: last ? colors.primary : colors.surfaceContainerHigh,
                  },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.trendLabels}>
        {points.map((p, i) => (
          <Text
            key={p.from}
            variant="labelSm"
            color={i === points.length - 1 ? 'onSurface' : 'onSurfaceVariant'}
            numberOfLines={1}
            style={styles.trendLabel}
          >
            {label(p.from)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Seçili para biriminde dönem kaydı yoksa: aynı düzen, sıfır tutarlar. */
function emptySummary(currency: Currency): CurrencySummary {
  return {
    currency,
    incomeCents: 0,
    expenseCents: 0,
    netCents: 0,
    transactionCount: 0,
    topCategories: [],
    byAccount: [],
    transferCount: 0,
  };
}

function AccountsBlock({
  summary: s,
  accounts,
  currency: c,
  locale: l,
}: {
  summary: CurrencySummary;
  accounts: readonly Account[];
  currency: Currency;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const rows = s.byAccount
    .map((f) => ({ flow: f, account: accounts.find((a) => a.id === f.accountId) }))
    .filter((r) => r.account);
  if (rows.length < 2) return null;
  return (
    <ListGroup
      title={t('summary.byAccount')}
      titleVariant="small"
      inset={spacing.lg + 40 + spacing.md}
    >
      {rows.map(({ flow, account }) => (
        <Row
          key={flow.accountId}
          icon={
            <CategoryIcon icon={accountIcon(account!)} tone={accountTone(account!)} size={40} />
          }
          title={accountName(account!, t)}
          subtitle={`${t('summary.income')} ${formatCurrency(fromCents(flow.incomeCents), c, l)}`}
          value={`−${formatCurrency(fromCents(flow.expenseCents), c, l)}`}
        />
      ))}
    </ListGroup>
  );
}

/**
 * Önceki döneme göre değişim. Taraflardan biri 0 ise oran anlamsız (±%100 / sonsuz), yuvarlanmış
 * sonuç 0 ise "%0" gürültüdür → null döner, satır hiç çizilmez.
 */
function comparableChange(currentCents: number, previousCents: number | undefined): number | null {
  if (!previousCents || !currentCents) return null;
  const change = percentChange(currentCents, previousCents);
  return change === 0 ? null : change;
}

function HeroStat({
  label,
  cents,
  change,
  currency,
  locale,
}: {
  label: string;
  cents: number;
  change: number | null;
  currency: Currency;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.heroStat}>
      <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
        {label}
      </Text>
      <Text variant="labelMd" style={[styles.heroValue, { color: colors.onHero }]}>
        {formatCurrency(fromCents(cents), currency, locale)}
      </Text>
      {change !== null ? (
        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
          {t('summary.change', {
            // İşaret yüzde işaretinden önce gelir (TR "−%7", EN "−7%"); "%-7" oluşmaz.
            sign: change > 0 ? '+' : change < 0 ? '−' : '',
            percent: Math.abs(change),
          })}
        </Text>
      ) : null}
    </View>
  );
}

function Row({
  icon,
  title,
  subtitle,
  value,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  value: string;
}) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${title}, ${value}, ${subtitle}`}>
      {icon}
      <View style={styles.rowText}>
        <Text variant="labelMd" numberOfLines={1} style={styles.rowTitle}>
          {title}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text variant="labelMd" style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  trendCard: { borderRadius: radii.xl - 4, padding: spacing.lg, gap: spacing.md },
  trendChart: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  trendSlot: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  trendBar: { marginHorizontal: 4, borderRadius: 6 },
  trendLabels: { flexDirection: 'row', gap: spacing.sm },
  trendLabel: { flex: 1, textAlign: 'center' },
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  periodRow: { flexDirection: 'row', alignItems: 'center', marginTop: -spacing.md },
  periodLabel: { flex: 1, textAlign: 'center', fontSize: 15 },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  heroRow: { flexDirection: 'row', gap: spacing.lg, marginTop: 12 },
  heroStat: { flex: 1, gap: 2 },
  heroValue: { fontSize: 16, fontVariant: ['tabular-nums'] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    minHeight: 64,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15 },
  rowValue: { fontVariant: ['tabular-nums'] },
  footnote: { paddingHorizontal: 4, marginTop: -spacing.sm },
});
