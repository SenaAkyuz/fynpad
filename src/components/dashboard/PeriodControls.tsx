import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CustomRangePickerModal } from '@/components/CustomRangePickerModal';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import type { SegmentOption } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import {
  formatPeriodLabel,
  getNextPeriod,
  getPeriodRange,
  getPreviousPeriod,
  getTodayPeriod,
  isCurrentPeriod,
} from '@/lib/period';
import { useAppStore } from '@/stores/useAppStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { PeriodFilter } from '@/types/period';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Ekrana özel, ortak store'u değiştirmeden gösterilen geçici dönem (ör. Analiz'de "Bütçeleri
 * yönet" → bu ay; ana sayfanın dönemi değişmez). Kullanıcı bu ekranda dönemi değiştirdiğinde
 * yeni dönem (yerel dönemden hesaplanarak) ortak store'a yazılır ve `clear` çağrılır.
 */
export type LocalPeriod = { filter: PeriodFilter; clear: () => void };

/**
 * Takvim-bazlı dönem seçicinin (PeriodSelector) mantığı, parçalara bölünmüş hâlde:
 * tip segmenti (Gün/Ay/Yıl/Özel — HAFTA YOK), önceki/sonraki gezinme, "bugüne dön" ve
 * Özel → CustomRangePickerModal. Durum usePeriodStore'da; bu hook yalnızca görünümü ayırır
 * (dashboard'da parçalar hero'nun farklı yerlerinde duruyor).
 */
export function usePeriodControls(local?: LocalPeriod | null) {
  const { t } = useTranslation();
  const locale = useAppStore((s) => s.locale);

  const storeFilter = usePeriodStore((s) => s.filter);
  const storeSetType = usePeriodStore((s) => s.setType);
  const storeSetCustomRange = usePeriodStore((s) => s.setCustomRange);
  const setFilter = usePeriodStore((s) => s.setFilter);
  const storeGoPrevious = usePeriodStore((s) => s.goPrevious);
  const storeGoNext = usePeriodStore((s) => s.goNext);
  const storeGoToday = usePeriodStore((s) => s.goToday);

  const filter = local?.filter ?? storeFilter;
  // Yerel dönem varken her değişiklik ondan hesaplanıp ortak store'a yazılır, yerel dönem biter.
  const commit = (apply: () => void) => {
    apply();
    local?.clear();
  };
  const setType = (type: 'day' | 'month' | 'year') => commit(() => storeSetType(type));
  const setCustomRange = (start: string, end: string) =>
    commit(() => storeSetCustomRange(start, end));
  const goPrevious = local
    ? () => commit(() => setFilter(getPreviousPeriod(local.filter)))
    : storeGoPrevious;
  const goNext = local ? () => commit(() => setFilter(getNextPeriod(local.filter))) : storeGoNext;
  const goToday = local
    ? () =>
        commit(() =>
          setFilter(getTodayPeriod(local.filter.type === 'custom' ? 'month' : local.filter.type))
        )
    : storeGoToday;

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
      <MotionPressable scaleTo={PRESS_SCALE.icon}
        accessibilityRole="button"
        accessibilityLabel={t('period.previous', { defaultValue: 'Önceki dönem' })}
        hitSlop={13}
        onPress={goPrevious}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Icon name="chevron-left" size={18} color={colors.onHeroVariant} />
      </MotionPressable>
      <MotionPressable scaleTo={PRESS_SCALE.icon}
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
      </MotionPressable>
      <MotionPressable scaleTo={PRESS_SCALE.icon}
        accessibilityRole="button"
        accessibilityLabel={t('period.next', { defaultValue: 'Sonraki dönem' })}
        hitSlop={13}
        onPress={goNext}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Icon name="chevron-right" size={18} color={colors.onHeroVariant} />
      </MotionPressable>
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
      <MotionPressable scaleTo={PRESS_SCALE.icon} accessibilityRole="button" disabled={!isCustom} onPress={openPicker} style={styles.navLabel}>
        <Text numberOfLines={1} style={[styles.navLabelText, { color: colors.onSurface }]}>
          {label}
        </Text>
        {isCustom ? <Icon name="calendar" size={14} color={colors.onSurfaceVariant} strokeWidth={2} /> : null}
      </MotionPressable>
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
  // Özel aralıkta dönüş zaten dönem seçicisinde (Gün/Ay/Yıl); ayrı satır eklenip düzen kaymaz.
  if (controls.isCurrent || controls.isCustom) return null;
  const color = tone === 'hero' ? colors.onHero : colors.onSurface;
  return (
    <MotionPressable scaleTo={PRESS_SCALE.icon}
      accessibilityRole="button"
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      onPress={controls.goToday}
      style={({ pressed }) => [styles.today, pressed && styles.pressed]}
    >
      <Icon name="rotate-ccw" size={14} color={color} strokeWidth={2} />
      <Text variant="labelSm" style={{ color }}>
        {controls.todayLabel}
      </Text>
    </MotionPressable>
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
