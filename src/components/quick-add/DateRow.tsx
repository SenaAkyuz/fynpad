import { PlatformDatePicker } from '@/components/ui/PlatformDatePicker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { InlineDatePicker } from '@/components/ui/InlineDatePicker';

import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatAbsoluteDate } from '@/lib/format';
import { type ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';

export type DateRowProps = {
  /** 'YYYY-MM-DD' */
  value: string;
  onChange: (iso: string) => void;
  locale: Locale;
  /** opsiyonel etiket override (default: quickAdd.date). Recurring config'de "Başlangıç"/"Bitiş". */
  label?: string;
  /** 'YYYY-MM-DD' — seçilebilir minimum tarih (örn. bitiş ≥ başlangıç). */
  minimumDate?: string;
  /**
   * true → beyaz bir grubun (ListGroup) içindeki satır: kendi zemini/köşesi yok.
   * false (varsayılan) → tek başına duran dolgulu satır.
   */
  grouped?: boolean;
  /** Verilirse ikon, bu tonda küçük kare karo (34) içinde çizilir (canlı grup satırları). */
  tone?: ToneName;
};

/**
 * Tarih satırı: takvim ikonu + etiket, sağda soluk tarih + ›. Tap → native date picker.
 * Geçmiş ve gelecek tarih kabul edilir (brief 4.2).
 */
export function DateRow({ value, onChange, locale, label, minimumDate, grouped = false, tone }: DateRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [show, setShow] = useState(false);
  // iOS: takvim satırın altında açılır (Takvim uygulaması gibi). Ekleme ekranı zaten bir modal;
  // üstüne ikinci bir modal (sheet) açmak bazı iPhone'larda takvimi hiç göstermiyordu.
  const inlineIos = Platform.OS === 'ios';

  const title = label ?? t('quickAdd.date');

  return (
    <Animated.View layout={reduceMotion ? undefined : LinearTransition.duration(220)}>
      <View style={[styles.row, !grouped && [styles.standalone, { backgroundColor: colors.surfaceContainer }]]}>
      <MotionPressable
        scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${formatAbsoluteDate(value, locale)}`}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        accessibilityState={inlineIos ? { expanded: show } : undefined}
        onPress={() => setShow((v) => (inlineIos ? !v : true))}
      >
        {tone ? (
          <CategoryIcon icon="calendar" tone={tone} size={34} shape="square" />
        ) : (
          <Icon name="calendar" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        )}
        <Text variant="labelMd" style={styles.label} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1}>
          {formatAbsoluteDate(value, locale)}
        </Text>
        <Icon
          name={inlineIos && show ? 'chevron-down' : 'chevron-right'}
          size={18}
          color={colors.outline}
          strokeWidth={1.9}
        />
      </MotionPressable>

      {inlineIos ? null : (
        <PlatformDatePicker
          visible={show}
          title={title}
          value={value}
          minimumDate={minimumDate}
          onChange={onChange}
          onClose={() => setShow(false)}
        />
      )}
      </View>
      {inlineIos && show ? (
        <InlineDatePicker
          value={value}
          minimumDate={minimumDate}
          onChange={onChange}
          onDone={() => setShow(false)}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  standalone: {
    borderRadius: 18,
  },
  press: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    flex: 1,
    fontSize: 15,
  },
});
