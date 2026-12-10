import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { formatDayLabel, RowDivider } from '@/components/dashboard/TransactionDayGroup';
import { TransactionItem } from '@/components/dashboard/TransactionItem';
import { PlannedItemRow } from '@/components/planning/PlannedItemRow';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useCategories } from '@/hooks/useCategories';
import { usePlanningData } from '@/hooks/usePlanning';
import { formatMonthYear, toISODate } from '@/lib/format';
import {
  plannedItemCategoryId,
  plannedItemKey,
  plannedItemsBetween,
  type PlannedItem,
} from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import { spacing } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Locale, Transaction } from '@/types';
import { PremiumGate } from '@/components/premium/PremiumGate';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

type DayMarks = { planned: boolean; income: boolean; actual: boolean };

/** Haftanın ilk günü: TR pazartesi, EN pazar. */
function weekdayLabels(locale: Locale): string[] {
  const fmt = new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'narrow' });
  // 2023-01-01 pazar; pazartesi başlangıcı için 1 kaydır.
  const start = locale === 'tr' ? 2 : 1;
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, start + i)));
}

/**
 * Finansal takvim: ay ızgarası + seçili günün listesi. Geçmiş/bugün için gerçekleşen işlemler,
 * gelecek için planlı ödemeler (abonelik, tekrarlayan, kart son ödeme). Gün hücresinde tutar
 * gösterilmez: farklı para birimleri tek sayıda toplanamaz; yalnızca işaret noktaları var.
 */
/** Premium aracı: abonelik yoksa bilgi kartı gösterilir (kayıtlara erişim etkilenmez). */
export default function CalendarScreenRoute() {
  const { t } = useTranslation();
  return (
    <PremiumGate feature="planning.calendar" title={t('calendar.title')}>
      <CalendarScreen />
    </PremiumGate>
  );
}

function CalendarScreen() {
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors, resolved } = useTheme();
  const incomeColor = getTone('green', resolved === 'dark').fg;
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const { plannedSources, transactions } = usePlanningData();
  const { data: categories = [] } = useCategories();

  const todayISO = toISODate(new Date());
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(todayISO);

  const monthKey = toISODate(month).slice(0, 7);
  const monthStart = toISODate(month);
  const monthEnd = toISODate(new Date(month.getFullYear(), month.getMonth() + 1, 0));

  // Planlı kalemler yalnızca bugünden sonrası (bugüne kadar olanlar zaten işlem olarak var).
  const planned = useMemo(() => {
    if (monthEnd <= todayISO) return [];
    const dayBefore = new Date(month.getFullYear(), month.getMonth(), 0);
    const fromISO = monthStart > todayISO ? toISODate(dayBefore) : todayISO;
    return plannedItemsBetween({ ...plannedSources, fromISO, toISO: monthEnd });
  }, [plannedSources, month, monthStart, monthEnd, todayISO]);

  const plannedByDay = useMemo(() => {
    const map = new Map<string, PlannedItem[]>();
    for (const item of planned) map.set(item.date, [...(map.get(item.date) ?? []), item]);
    return map;
  }, [planned]);
  const actualByDay = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      if (!tx.date.startsWith(monthKey) || tx.date > todayISO) continue;
      map.set(tx.date, [...(map.get(tx.date) ?? []), tx]);
    }
    return map;
  }, [transactions, monthKey, todayISO]);

  const marks = (iso: string): DayMarks => {
    const p = plannedByDay.get(iso) ?? [];
    return {
      planned: p.some((i) => i.kind === 'expense'),
      income: p.some((i) => i.kind === 'income'),
      actual: (actualByDay.get(iso)?.length ?? 0) > 0,
    };
  };

  // Izgara hücreleri: baştaki boşluklar + ayın günleri.
  const cells = useMemo(() => {
    const firstWeekday = month.getDay(); // 0 pazar
    const lead = locale === 'tr' ? (firstWeekday + 6) % 7 : firstWeekday;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= days; d += 1) {
      out.push(toISODate(new Date(month.getFullYear(), month.getMonth(), d)));
    }
    while (out.length % 7) out.push(null);
    return out;
  }, [month, locale]);

  const shiftMonth = (delta: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    const nextKey = toISODate(next).slice(0, 7);
    setSelected(todayISO.startsWith(nextKey) ? todayISO : toISODate(next));
  };

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const dayActual = actualByDay.get(selected) ?? [];
  const dayPlanned = plannedByDay.get(selected) ?? [];
  const labels = weekdayLabels(locale);

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t('calendar.title')} />

        <View style={styles.content}>
          <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
            <View style={styles.monthRow}>
              <IconButton
                icon="chevron-left"
                size={44}
                accessibilityLabel={t('calendar.previousMonth')}
                onPress={() => shiftMonth(-1)}
              />
              <Text variant="labelMd" accessibilityRole="header" style={styles.monthTitle}>
                {formatMonthYear(monthKey, locale)}
              </Text>
              <IconButton
                icon="chevron-right"
                size={44}
                accessibilityLabel={t('calendar.nextMonth')}
                onPress={() => shiftMonth(1)}
              />
            </View>

            <View style={styles.week}>
              {labels.map((l, i) => (
                <Text key={i} variant="labelSm" color="onSurfaceVariant" style={styles.weekday}>
                  {l}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((iso, i) => {
                if (!iso) return <View key={`e${i}`} style={styles.cell} />;
                const m = marks(iso);
                const isSel = iso === selected;
                const isToday = iso === todayISO;
                // Noktalar yalnız görsel; ekran okuyucu aynı bilgiyi lejant adlarıyla duyar.
                const a11yMarks = [
                  m.actual && t('calendar.legendActual'),
                  m.planned && t('calendar.legendPlanned'),
                  m.income && t('calendar.legendIncome'),
                ].filter(Boolean);
                return (
                  <MotionPressable scaleTo={PRESS_SCALE.row}
                    key={iso}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSel }}
                    accessibilityLabel={[formatDayLabel(iso, locale), ...a11yMarks].join(', ')}
                    onPress={() => setSelected(iso)}
                    style={styles.cell}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isSel && { backgroundColor: colors.accent },
                        !isSel && isToday && { borderWidth: 1.5, borderColor: colors.onSurface },
                      ]}
                    >
                      <Text
                        variant="labelMd"
                        style={[
                          styles.dayNum,
                          { color: isSel ? colors.onAccent : colors.onSurface },
                        ]}
                      >
                        {Number(iso.slice(8))}
                      </Text>
                    </View>
                    <View style={styles.dots}>
                      {m.actual ? (
                        <View style={[styles.dot, { backgroundColor: colors.outline }]} />
                      ) : null}
                      {m.planned ? (
                        <View style={[styles.dot, { backgroundColor: colors.onSurface }]} />
                      ) : null}
                      {m.income ? (
                        <View style={[styles.dot, { backgroundColor: incomeColor }]} />
                      ) : null}
                    </View>
                  </MotionPressable>
                );
              })}
            </View>

            <View style={styles.legend}>
              <Legend color={colors.outline} label={t('calendar.legendActual')} />
              <Legend color={colors.onSurface} label={t('calendar.legendPlanned')} />
              <Legend color={incomeColor} label={t('calendar.legendIncome')} />
            </View>
          </View>

          <View style={[styles.dayCard, { backgroundColor: colors.surfaceContainerLowest }]}>
            <Text variant="labelMd" accessibilityRole="header" style={styles.dayLabel}>
              {formatDayLabel(selected, locale)}
            </Text>
            {dayActual.length === 0 && dayPlanned.length === 0 ? (
              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.none}>
                {t('calendar.emptyDay')}
              </Text>
            ) : null}
            {dayActual.map((tx, i) => (
              <Fragment key={tx.id}>
                {i > 0 ? <RowDivider /> : null}
                <TransactionItem
                  transaction={tx}
                  category={categoryById.get(tx.categoryId)}
                  locale={locale}
                  onPress={() => router.push(`/transaction-edit?id=${tx.id}`)}
                />
              </Fragment>
            ))}
            {dayPlanned.map((item, i) => (
              <Fragment
                key={plannedItemKey(item)}
              >
                {i > 0 || dayActual.length > 0 ? <RowDivider /> : null}
                <PlannedItemRow
                  item={item}
                  category={categoryById.get(plannedItemCategoryId(item) ?? '')}
                  locale={locale}
                  showDate={false}
                />
              </Fragment>
            ))}
            <View style={styles.dayFoot} />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text variant="labelSm" color="onSurfaceVariant">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  card: { borderRadius: 20, padding: 12 },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  monthTitle: { flex: 1, textAlign: 'center', fontSize: 16 },
  week: { flexDirection: 'row' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 4, minHeight: 48 },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: { fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 16,
    rowGap: 4,
    paddingTop: 10,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dayCard: { borderRadius: 20, overflow: 'hidden' },
  dayLabel: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2, fontSize: 14 },
  none: { paddingHorizontal: 16, paddingVertical: 14 },
  dayFoot: { height: 4 },
});
