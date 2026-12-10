import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { IconButton } from '@/components/ui/IconButton';
import { EASE_OUT, MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';
import { Text } from '@/components/ui/Text';
import { isDayEnabled, monthCells, monthKeyOf, weekdayLabels } from '@/lib/calendarGrid';
import { formatAbsoluteDate, formatMonthYear, fromISODate, toISODate } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { useTheme } from '@/theme/useTheme';

export type CalendarGridProps = {
  /** Seçili gün (YYYY-MM-DD). */
  value: string;
  minimumDate?: string;
  maximumDate?: string;
  /** Bir güne dokunulunca (YYYY-MM-DD). */
  onSelect: (iso: string) => void;
};

/**
 * Uygulamanın kendi takvimi (iOS + Android aynı görünüm): Finansal takvim ekranıyla aynı dil —
 * ortada "Aralık 2026", iki yanda ‹ ›, dar gün başlıkları, seçili gün lime daire, bugün ince halka.
 * Ay değişince ızgara geldiği yönden birkaç piksel kayarak belirir (UI thread, azaltılmış harekette
 * yalnız anında değişir). Sistem diyaloğu (Android'de yeşil) kullanılmaz; davranış aynı: güne dokun
 * → değer yazılır.
 */
export function CalendarGrid({ value, minimumDate, maximumDate, onSelect }: CalendarGridProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const reduceMotion = useReducedMotion();
  const [month, setMonth] = useState(() => fromISODate(value));
  const todayISO = toISODate(new Date());

  const cells = useMemo(() => monthCells(month, locale), [month, locale]);
  const labels = useMemo(() => weekdayLabels(locale), [locale]);
  const key = monthKeyOf(month);
  const canPrev = !minimumDate || key > minimumDate.slice(0, 7);
  const canNext = !maximumDate || key < maximumDate.slice(0, 7);

  const shift = useSharedValue(0);
  const fade = useSharedValue(1);
  const gridStyle = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [{ translateX: shift.get() }],
  }));

  const shiftMonth = (delta: number) => {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
    if (reduceMotion) return;
    shift.set(delta * 14);
    fade.set(0.2);
    shift.set(withTiming(0, { duration: 200, easing: EASE_OUT }));
    fade.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.monthRow}>
        <IconButton
          icon="chevron-left"
          size={40}
          tone="plain"
          disabled={!canPrev}
          accessibilityLabel={t('calendar.previousMonth')}
          onPress={() => shiftMonth(-1)}
          style={!canPrev && styles.muted}
        />
        <Text variant="labelMd" accessibilityRole="header" style={styles.monthTitle}>
          {formatMonthYear(key, locale)}
        </Text>
        <IconButton
          icon="chevron-right"
          size={40}
          tone="plain"
          disabled={!canNext}
          accessibilityLabel={t('calendar.nextMonth')}
          onPress={() => shiftMonth(1)}
          style={!canNext && styles.muted}
        />
      </View>

      <View style={styles.week}>
        {labels.map((l, i) => (
          <Text key={i} variant="labelSm" color="onSurfaceVariant" style={styles.weekday}>
            {l}
          </Text>
        ))}
      </View>

      <Animated.View style={[styles.grid, gridStyle]}>
        {cells.map((iso, i) => {
          if (!iso) return <View key={`e${i}`} style={styles.cell} />;
          const enabled = isDayEnabled(iso, minimumDate, maximumDate);
          const isSel = iso === value;
          const isToday = iso === todayISO;
          return (
            <MotionPressable
              scaleTo={PRESS_SCALE.icon}
              key={iso}
              disabled={!enabled}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel, disabled: !enabled }}
              accessibilityLabel={formatAbsoluteDate(iso, locale)}
              onPress={() => onSelect(iso)}
              style={styles.cell}
            >
              <View
                style={[
                  styles.day,
                  isSel && { backgroundColor: colors.accent },
                  !isSel && isToday && { borderWidth: 1.5, borderColor: colors.onSurface },
                ]}
              >
                <Text
                  variant="labelMd"
                  style={[
                    styles.dayNum,
                    {
                      color: isSel ? colors.onAccent : enabled ? colors.onSurface : colors.outline,
                    },
                    isSel && styles.dayNumSel,
                  ]}
                >
                  {Number(iso.slice(8))}
                </Text>
              </View>
            </MotionPressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 4, paddingBottom: 4 },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  monthTitle: { flex: 1, textAlign: 'center', fontSize: 16 },
  muted: { opacity: 0.3 },
  week: { flexDirection: 'row' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', height: 44 },
  day: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: { fontVariant: ['tabular-nums'] },
  dayNumSel: { fontFamily: 'Geist_600SemiBold', fontWeight: '600' },
});
