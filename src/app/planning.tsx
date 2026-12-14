import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { NAV_ROW_INSET, NavRow } from '@/components/planning/NavRow';
import { ValueRow } from '@/components/planning/ValueRow';
import { PlannedItemRow } from '@/components/planning/PlannedItemRow';
import { CurrencySelector } from '@/components/CurrencySelector';
import { AmountText } from '@/components/ui/AmountText';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoButton } from '@/components/ui/InfoButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useCategories } from '@/hooks/useCategories';
import { useCurrencyOptions } from '@/hooks/useCurrencyOptions';
import { usePlanningData, useReportingCurrency, useSpendable, useUpcoming } from '@/hooks/usePlanning';
import { formatCurrency } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { plannedItemCategoryId, plannedItemKey } from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

const UPCOMING_DAYS = 14;

/**
 * Planlama: günlük harcanabilir tutar (para birimi başına), dökümü, önümüzdeki
 * 14 günün planlı ödemeleri ve takvim/özet girişleri. Para birimleri asla toplanmaz.
 */
export default function PlanningScreen() {
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const reporting = useReportingCurrency();
  const { transactions, rules, isLoading } = usePlanningData();
  const { data: categories = [] } = useCategories();
  const upcoming = useUpcoming(UPCOMING_DAYS);

  // Seçenekler ortak kaynaktan (diğer ekranlarla aynı liste ve sıra) + aktif kurallar ve
  // raporlama birimi. Günlük pay tek para biriminde hesaplandığı için burada "Tümü" yok.
  const extraCurrencies = useMemo(
    () => [{ currency: reporting }, ...rules.filter((r) => r.active)],
    [rules, reporting]
  );
  const currencies = useCurrencyOptions(extraCurrencies);
  // Ana sayfa, analiz ve aboneliklerle ortak görünüm para birimi: bir ekranda seçilen diğerlerinde de geçerli.
  const viewCurrency = useAppStore((s) => s.viewCurrency);
  const setPicked = useAppStore((s) => s.setViewCurrency);
  const picked = viewCurrency && viewCurrency !== 'ALL' ? viewCurrency : null;
  // Ana sayfadaki tutardan gelindiyse aynı para birimiyle açılır (orada TRY görüp burada USD açılmasın).
  const { currency: linked } = useLocalSearchParams<{ currency?: string }>();
  const currency =
    picked && currencies.includes(picked)
      ? picked
      : (currencies.find((c) => c === linked) ?? reporting);

  const { value: safe } = useSpendable(currency);
  const usedTodayPct = !safe
    ? 0
    : safe.todayLeftCents < 0
      ? 100
      : safe.spentTodayCents > 0
        ? Math.max(3, (safe.spentTodayCents / safe.dailyAllowanceCents) * 100)
        : 0;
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
            <CurrencySelector
              options={currencies}
              value={currency}
              onChange={(v) => setPicked(v === 'ALL' ? null : v)}
              allowAll={false}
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
                  {/* Hesap yöntemi ekranda paragraf değil, (i) içinde. */}
                  <InfoButton
                    title={t('planning.todayLeft')}
                    body={t('planning.todayInfo')}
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
                {/* Bugünkü payın ne kadarı harcandı. Lime dolgu (Hedefler hero'suyla aynı dil); aşımda kırmızı. */}
                <View
                  style={[styles.heroTrack, { backgroundColor: colors.heroContainer }]}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                >
                  <View
                    style={[
                      styles.heroFill,
                      {
                        width: `${usedTodayPct}%`,
                        backgroundColor: safe.todayLeftCents < 0 ? colors.tertiary : colors.accent,
                      },
                    ]}
                  />
                </View>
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

              {/* Hero'daki tutarın dökümü: satırlar yukarıdan aşağı toplanır. */}
              <ListGroup title={t('planning.untilMonthEnd')} titleVariant="small">
                <ValueRow
                  label={t('planning.cash')}
                  hint={t('planning.cashHint')}
                  value={money(safe.cashCents)}
                />
                {safe.cardDebtCents > 0 ? (
                  <ValueRow label={t('planning.cardDebt')} value={money(-safe.cardDebtCents)} />
                ) : null}
                <ValueRow
                  label={t('planning.upcoming')}
                  hint={t('planning.upcomingHint')}
                  value={money(-safe.upcomingCents)}
                />
                <ValueRow
                  label={t('planning.monthLeft')}
                  value={money(safe.monthLeftCents)}
                  emphasis
                  negative={safe.monthLeftCents < 0}
                />
              </ListGroup>
            </>
          ) : (
            <EmptyState
              icon="target"
              body={t('planning.emptySafe', { currency })}
              action={{ label: t('planning.openAccounts'), onPress: () => router.push('/accounts') }}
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
