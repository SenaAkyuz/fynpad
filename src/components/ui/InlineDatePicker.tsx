import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { CalendarGrid } from '@/components/ui/CalendarGrid';
import { EASE_OUT } from '@/components/ui/MotionPressable';
import { spacing } from '@/theme/tokens';

export type InlineDatePickerProps = {
  /** 'YYYY-MM-DD' */
  value: string;
  minimumDate?: string;
  maximumDate?: string;
  /** Gün seçildiğinde (YYYY-MM-DD). */
  onChange: (iso: string) => void;
  /** Gün seçildikten sonra takvimi kapatmak için. */
  onDone: () => void;
};

/**
 * Satır içi takvim (iOS + Android): tarih satırının hemen altında açılır. Form ekranları zaten modal
 * olduğu için üstüne ikinci bir modal açılmaz. Uygulamanın kendi takvimi (CalendarGrid) çizilir;
 * sistem takvimi (Android'de yeşil diyalog) kullanılmaz. Gün seçilince değer yazılır ve takvim kapanır.
 */
export function InlineDatePicker({ value, minimumDate, maximumDate, onChange, onDone }: InlineDatePickerProps) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(200).easing(EASE_OUT)}
      exiting={reduceMotion ? undefined : FadeOut.duration(140)}
      style={styles.wrap}
    >
      <CalendarGrid
        value={value}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onSelect={(iso) => {
          onChange(iso);
          onDone();
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
});
