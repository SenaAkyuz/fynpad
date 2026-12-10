import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

export type SwitchProps = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

/**
 * Maket anahtarı (50×30). Açık temada: açık = mürekkep ray + lime top, kapalı = gri ray + beyaz top.
 * Koyu temada mürekkep (onSurface) beyaza döndüğü için açık = lime ray + mürekkep top, kapalı = koyu
 * ray + soluk top. Pasifken soluklaşır.
 */
export function Switch({ value, onValueChange, accessibilityLabel, disabled = false }: SwitchProps) {
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  const track = value ? (dark ? colors.accent : colors.onSurface) : colors.surfaceContainerHighest;
  const knob = value
    ? dark
      ? colors.onAccent
      : colors.accent
    : dark
      ? colors.outline
      : colors.surfaceContainerLowest;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={[styles.track, { backgroundColor: track }, disabled && styles.disabled]}
    >
      <View style={[styles.knob, value ? { right: 3 } : { left: 3 }, { backgroundColor: knob }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 50, height: 30, borderRadius: 15 },
  disabled: { opacity: 0.4 },
  knob: { position: 'absolute', top: 3, width: 24, height: 24, borderRadius: 12 },
});
