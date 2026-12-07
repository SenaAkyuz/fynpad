import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { CustomRangePickerModal } from '@/components/CustomRangePickerModal';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import type { SegmentOption } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { formatPeriodLabel, getPeriodRange, isCurrentPeriod } from '@/lib/period';
import { useAppStore } from '@/stores/useAppStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Takvim-bazlı dönem seçicinin (PeriodSelector) mantığı, parçalara bölünmüş hâlde:
 * tip segmenti (Gün/Ay/Yıl/Özel — HAFTA YOK), önceki/sonraki gezinme, "bugüne dön" ve
 * Özel → CustomRangePickerModal. Durum usePeriodStore'da; bu hook yalnızca görünümü ayırır
 * (dashboard'da parçalar hero'nun farklı yerlerinde duruyor).
 */
export function usePeriodControls() {
  const { t } = useTranslation();
  const locale = useAppStore((s) => s.locale);

  const filter = usePeriodStore((s) => s.filter);
  const setType = usePeriodStore((s) => s.setType);
  const setCustomRange = usePeriodStore((s) => s.setCustomRange);
  const goPrevious = usePeriodStore((s) => s.goPrevious);
  const goNext = usePeriodStore((s) => s.goNext);
  const goToday = usePeriodStore((s) => s.goToday);

  const [pickerOpen, setPickerOpen] = useState(false);

  const options: SegmentOption[] = [
    { value: 'day', label: t('dashboard.period.day') },
    { value: 'month', label: t('dashboard.period.month') },
    { value: 'year', label: t('dashboard.period.year') },
    { value: 'custom', label: t('dashboard.period.custom') },
  ];

  const onChangeType = (value: string) => {
    if (value === 'custom') {
      setPickerOpen(true);
    } else {
      setType(value as 'day' | 'month' | 'year');
    }
  };

  const isCurrent = isCurrentPeriod(filter);
  const todayKey = filter.type === 'custom' ? 'month' : filter.type;
  const { from, to } = getPeriodRange(filter);

  const pickerModal = (
    <CustomRangePickerModal
      visible={pickerOpen}
      initialStart={from}
      initialEnd={to}
      onClose={() => setPickerOpen(false)}
      onConfirm={(s, e) => {
        setCustomRange(s, e);
        setPickerOpen(false);
      }}
    />
  );

  return {
    filter,
    options,
    onChangeType,
    label: formatPeriodLabel(filter, locale),
    isCustom: filter.type === 'custom',
    openPicker: () => setPickerOpen(true),
    goPrevious,
    goNext,
    goToday,
    isCurrent,
    todayLabel: t(`period.goToCurrent.${todayKey}`),
    pickerModal,
  };
}

export type PeriodControls = ReturnType<typeof usePeriodControls>;

/** Hero (koyu) alan için kompakt "‹ Aralık 2026 ›" gezinmesi. */
export function HeroPeriodNav({ controls }: { controls: PeriodControls }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { label, isCustom, openPicker, goPrevious, goNext } = controls;
  return (
    <View style={styles.heroNav}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('period.previous', { defaultValue: 'Önceki dönem' })}
        hitSlop={12}
        onPress={goPrevious}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Icon name="chevron-left" size={18} color={colors.onHeroVariant} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        disabled={!isCustom}
        onPress={openPicker}
        style={styles.heroLabel}
      >
        <Text variant="labelMd" numberOfLines={1} style={{ color: colors.onHero, flexShrink: 1 }}>
          {label}
        </Text>
        {isCustom ? <Icon name="calendar" size={13} color={colors.onHeroVariant} strokeWidth={2} /> : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('period.next', { defaultValue: 'Sonraki dönem' })}
        hitSlop={12}
        onPress={goNext}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Icon name="chevron-right" size={18} color={colors.onHeroVariant} />
      </Pressable>
    </View>
  );
}

/** Açık zeminde: yuvarlak ‹ › butonları + ortada dönem etiketi. */
export function PeriodNav({ controls }: { controls: PeriodControls }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { label, isCustom, openPicker, goPrevious, goNext } = controls;
  return (
    <View style={styles.nav}>
      <IconButton
        icon="chevron-left"
        size={36}
        accessibilityLabel={t('period.previous', { defaultValue: 'Önceki dönem' })}
        onPress={goPrevious}
      />
      <Pressable accessibilityRole="button" disabled={!isCustom} onPress={openPicker} style={styles.navLabel}>
        <Text numberOfLines={1} style={[styles.navLabelText, { color: colors.onSurface }]}>
          {label}
        </Text>
        {isCustom ? <Icon name="calendar" size={14} color={colors.onSurfaceVariant} strokeWidth={2} /> : null}
      </Pressable>
      <IconButton
        icon="chevron-right"
        size={36}
        accessibilityLabel={t('period.next', { defaultValue: 'Sonraki dönem' })}
        onPress={goNext}
      />
    </View>
  );
}

/** "Bugüne dön" bağlantısı (dönem güncel değilse). */
export function GoToCurrentLink({
  controls,
  tone = 'default',
}: {
  controls: PeriodControls;
  tone?: 'default' | 'hero';
}) {
  const { colors } = useTheme();
  if (controls.isCurrent) return null;
  const color = tone === 'hero' ? colors.onHero : colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={controls.goToday}
      style={({ pressed }) => [styles.today, pressed && styles.pressed]}
    >
      <Icon name="rotate-ccw" size={14} color={color} strokeWidth={2} />
      <Text variant="labelSm" style={{ color }}>
        {controls.todayLabel}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heroNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  heroLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    gap: spacing.sm,
  },
  navLabel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  navLabelText: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    flexShrink: 1,
  },
  today: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: 2,
  },
  pressed: { opacity: 0.6 },
});
