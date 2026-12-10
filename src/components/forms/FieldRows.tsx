import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { InlineDatePicker } from '@/components/ui/InlineDatePicker';
import { PlatformDatePicker } from '@/components/ui/PlatformDatePicker';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { formatAbsoluteDate } from '@/lib/format';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Kâğıt grup (PaperGroup) içindeki alan satırları: 56pt, 16 yatay boşluk, solda 18pt soluk ikon.
 * Hedef ve abonelik formlarındaki birebir kopyaların ortak hali.
 */

export type SheetDateRowProps = {
  label: string;
  /** 'YYYY-MM-DD' */
  value: string;
  onChange: (iso: string) => void;
  locale: Locale;
  minimumDate?: string;
};

/** Tarih satırı: ikon + etiket + değer + chevron; dokununca platform tarih seçicisi açılır. */
export function SheetDateRow({ label, value, onChange, locale, minimumDate }: SheetDateRowProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [show, setShow] = useState(false);
  const formatted = formatAbsoluteDate(value, locale);
  // iOS: takvim satırın altında açılır; modal ekranın üstüne ikinci modal açılmaz (bkz. InlineDatePicker).
  const inlineIos = Platform.OS === 'ios';

  return (
    <Animated.View layout={reduceMotion ? undefined : LinearTransition.duration(220)}>
      <MotionPressable scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${formatted}`}
        accessibilityState={inlineIos ? { expanded: show } : undefined}
        onPress={() => setShow((v) => (inlineIos ? !v : true))}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceContainer }]}
      >
        <Icon name="calendar" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="bodyMd" style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant">
          {formatted}
        </Text>
        <Icon
          name={inlineIos && show ? 'chevron-down' : 'chevron-right'}
          size={18}
          color={colors.outline}
          strokeWidth={1.9}
        />
      </MotionPressable>
      {inlineIos ? (
        show ? (
          <InlineDatePicker
            value={value}
            minimumDate={minimumDate}
            onChange={onChange}
            onDone={() => setShow(false)}
          />
        ) : null
      ) : (
        <PlatformDatePicker
          visible={show}
          title={label}
          value={value}
          minimumDate={minimumDate}
          onChange={onChange}
          onClose={() => setShow(false)}
        />
      )}
    </Animated.View>
  );
}

export type ToggleRowProps = {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  /** Soldaki ikon (ör. "Tarih belirle" için calendar, "Süresiz" için repeat). */
  icon: IconName;
};

/** Anahtar satırı: ikon + etiket + 50×30 anahtar. */
export function ToggleRow({ label, value, onValueChange, icon }: ToggleRowProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Icon name={icon} size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
      <Text variant="bodyMd" style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <Switch value={value} onValueChange={onValueChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  label: { flex: 1, fontFamily: 'Geist_500Medium', fontWeight: '500' },
});
