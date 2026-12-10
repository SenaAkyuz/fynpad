import DateTimePicker from '@react-native-community/datetimepicker';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { EASE_OUT } from '@/components/ui/MotionPressable';
import { fromISODate, toISODate } from '@/lib/format';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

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
 * iOS satır içi takvim: tarih satırının hemen altında açılır (iPhone Takvim uygulaması gibi).
 * Form ekranları zaten modal olduğu için üstüne ikinci bir modal (sheet) açılmaz; bu, bazı
 * iPhone'larda takvimin hiç görünmemesine yol açıyordu. Takvim kendi tema renginde (mürekkep
 * vurgu, açık/koyu) çizilir; gün seçilince değer yazılır ve takvim kapanır.
 */
export function InlineDatePicker({ value, minimumDate, maximumDate, onChange, onDone }: InlineDatePickerProps) {
  const { colors, resolved } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(200).easing(EASE_OUT)}
      exiting={reduceMotion ? undefined : FadeOut.duration(140)}
      style={styles.wrap}
    >
      <DateTimePicker
        value={fromISODate(value)}
        mode="date"
        display="inline"
        themeVariant={resolved === 'dark' ? 'dark' : 'light'}
        accentColor={colors.onSurface}
        minimumDate={minimumDate ? fromISODate(minimumDate) : undefined}
        maximumDate={maximumDate ? fromISODate(maximumDate) : undefined}
        onChange={(event, selected) => {
          // Ay değiştirmek değer değiştirmez; yalnız gün seçimi yazılır.
          if (event.type === 'set' && selected) {
            onChange(toISODate(selected));
            onDone();
          }
        }}
        style={styles.picker}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  // Yeni mimaride boyutu kendisi ölçemezse 0'a düşmesin: tam genişlik + en az takvim yüksekliği.
  picker: { alignSelf: 'stretch', minHeight: 330 },
});
