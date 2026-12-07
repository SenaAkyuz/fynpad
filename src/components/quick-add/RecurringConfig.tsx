import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { DateRow } from '@/components/quick-add/DateRow';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { fromISODate, toISODate } from '@/lib/format';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale, RecurringFrequency } from '@/types';
import type { RecurringRuleForm } from '@/lib/validation';

export type RecurringConfigProps = {
  value: RecurringRuleForm;
  onChange: (next: RecurringRuleForm) => void;
  locale: Locale;
};

const FREQUENCIES: { value: RecurringFrequency; labelKey: string }[] = [
  { value: 'daily', labelKey: 'recurring.freqDaily' },
  { value: 'weekly', labelKey: 'recurring.freqWeekly' },
  { value: 'monthly', labelKey: 'recurring.freqMonthly' },
  { value: 'yearly', labelKey: 'recurring.freqYearly' },
];

// Gösterim sırası Pzt→Pzr; değerler Postgres DOW (0=Pazar).
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DAYS = Array.from({ length: 30 }, (_, i) => i + 1); // 1..30, 31 = "Son gün"
const LAST_DAY = 31;

/**
 * Tekrarlama yapılandırması — recurring toggle açıkken görünür (QuickAddRecurring maketi):
 * #EDEEF0 sıklık hapları (seçili mürekkep), #F2F3F5 ayın günü ızgarası, #F2F3F5 grupta
 * başlangıç / süresiz / bitiş satırları (18pt soluk ikonlar).
 * Sıklığa göre koşullu picker: weekly→gün, monthly→ayın günü, yearly→ay + gün.
 */
export function RecurringConfig({ value, onChange, locale }: RecurringConfigProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const patch = (next: Partial<RecurringRuleForm>) => onChange({ ...value, ...next });

  const onFrequency = (frequency: RecurringFrequency) => {
    // Sıklık değişince ilgili olmayan gün alanlarını temizle, gerekli olanlara makul varsayılan ver.
    const start = fromISODate(value.startDate);
    patch({
      frequency,
      dayOfWeek: frequency === 'weekly' ? (value.dayOfWeek ?? start.getDay()) : null,
      dayOfMonth:
        frequency === 'monthly' || frequency === 'yearly'
          ? (value.dayOfMonth ?? start.getDate())
          : null,
      monthOfYear: frequency === 'yearly' ? (value.monthOfYear ?? start.getMonth() + 1) : null,
    });
  };

  const noEndDate = value.endDate == null;

  // Ayın günü ızgarası: tasarımdaki gibi 8 sütun (çok dar ekranda 7). Hücre genişliği
  // ölçülen genişlikten hesaplanır; "Son gün" iki hücre kaplar.
  const [gridWidth, setGridWidth] = useState(0);
  const cols = gridWidth > 0 && gridWidth < 260 ? 7 : 8;
  const cell = gridWidth > 0 ? Math.floor((gridWidth - DAY_GAP * (cols - 1)) / cols) : 0;

  const DayCell = ({ label, active, onPress, span = 1 }: { label: string; active: boolean; onPress: () => void; span?: number }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dayCell,
        { width: cell * span + DAY_GAP * (span - 1) },
        { backgroundColor: active ? colors.primary : colors.background },
        pressed && styles.pressed,
      ]}
    >
      <Text
        variant="labelMd"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ color: active ? colors.onPrimary : colors.onSurface }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.container}>
      {/* Sıklık */}
      <View style={styles.field}>
        <Text variant="labelMd">{t('recurring.frequency')}</Text>
        <View style={styles.chips}>
          {FREQUENCIES.map((f) => (
            <Pill
              key={f.value}
              label={t(f.labelKey)}
              selected={value.frequency === f.value}
              onPress={() => onFrequency(f.value)}
            />
          ))}
        </View>
      </View>

      {/* weekly → hangi gün */}
      {value.frequency === 'weekly' ? (
        <View style={styles.field}>
          <Text variant="labelMd">{t('recurring.dayOfWeek')}</Text>
          <View style={styles.chips}>
            {WEEKDAYS.map((d) => (
              <Pill
                key={d}
                label={t(`recurring.weekdays.${d}`)}
                selected={value.dayOfWeek === d}
                onPress={() => patch({ dayOfWeek: d })}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* yearly → hangi ay */}
      {value.frequency === 'yearly' ? (
        <View style={styles.field}>
          <Text variant="labelMd">{t('recurring.monthOfYear')}</Text>
          <View style={styles.chips}>
            {MONTHS.map((m) => (
              <Pill
                key={m}
                label={t(`recurring.months.${m}`)}
                selected={value.monthOfYear === m}
                onPress={() => patch({ monthOfYear: m })}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* monthly + yearly → ayın günü */}
      {value.frequency === 'monthly' || value.frequency === 'yearly' ? (
        <View style={styles.field}>
          <Text variant="labelMd">{t('recurring.dayOfMonth')}</Text>
          <View style={styles.dayGrid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
            {cell > 0 ? (
              <>
                {DAYS.map((d) => (
                  <DayCell
                    key={d}
                    label={String(d)}
                    active={value.dayOfMonth === d}
                    onPress={() => patch({ dayOfMonth: d })}
                  />
                ))}
                <DayCell
                  label={t('recurring.lastDayOfMonth')}
                  active={value.dayOfMonth === LAST_DAY}
                  onPress={() => patch({ dayOfMonth: LAST_DAY })}
                  span={2}
                />
              </>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Başlangıç / Süresiz / Bitiş — beyaz grup */}
      <View style={[styles.group, { backgroundColor: colors.background }]}>
        <DateRow
          grouped
          label={t('recurring.startDate')}
          value={value.startDate}
          onChange={(iso) => {
            // Bitiş başlangıçtan önce kalmasın.
            const fixEnd = value.endDate && value.endDate < iso ? iso : value.endDate;
            patch({ startDate: iso, endDate: fixEnd });
          }}
          locale={locale}
        />
        <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
        {/* Bitiş — "Süresiz" toggle; kapalıyken date picker */}
        <View style={styles.endRow}>
          <Icon name="repeat" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
          <Text variant="labelMd" style={styles.endLabel} numberOfLines={1}>
            {t('recurring.noEndDate')}
          </Text>
          <Switch
            accessibilityLabel={t('recurring.noEndDate')}
            value={noEndDate}
            onValueChange={(noEnd) => patch({ endDate: noEnd ? null : value.startDate })}
            trackColor={{ false: colors.surfaceContainerHighest, true: colors.onSurface }}
            thumbColor={noEndDate ? colors.accent : colors.surfaceContainerLowest}
            ios_backgroundColor={colors.surfaceContainerHighest}
          />
        </View>
        {!noEndDate ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            <DateRow
              grouped
              label={t('recurring.endDate')}
              value={value.endDate ?? value.startDate}
              minimumDate={value.startDate}
              onChange={(iso) => patch({ endDate: iso })}
              locale={locale}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}

/** Sıklık / gün hapı (maket: 36pt, #EDEEF0 zemin, seçili mürekkep + beyaz metin, 14/500). */
function Pill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: selected ? colors.primary : colors.surfaceContainer },
        pressed && styles.pressed,
      ]}
    >
      <Text variant="labelMd" numberOfLines={1} style={{ color: selected ? colors.onPrimary : colors.onSurface }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Form için makul varsayılan kural (transaction tarihinden türetilir). */
export function defaultRecurringRule(startISO: string): RecurringRuleForm {
  const start = fromISODate(startISO);
  return {
    frequency: 'monthly',
    dayOfWeek: null,
    dayOfMonth: start.getDate(),
    monthOfYear: null,
    startDate: startISO,
    endDate: null,
  };
}

/** Bugünün ISO tarihi (default startDate). */
export function todayISO(): string {
  return toISODate(new Date());
}

const DAY_GAP = 6;

const styles = StyleSheet.create({
  container: {
    gap: spacing.xl - 2,
  },
  field: {
    gap: spacing.md - 2,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: DAY_GAP,
  },
  pill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCell: {
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  group: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 46,
  },
  endRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  endLabel: {
    flex: 1,
    fontSize: 15,
  },
});
