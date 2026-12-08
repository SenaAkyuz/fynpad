import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type SubmitButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Spinner gösterir ve dokunmayı kapatır. */
  loading?: boolean;
  /** Verilirse etiketin solunda gösterilen ikon (maketlerde kaydet butonu ikonsuzdur). */
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

/**
 * Form sheet'lerinin ana "Kaydet" butonu (maket: 56pt mürekkep hap, beyaz 16/600 etiket).
 * Devre dışıyken aynı hap soluklaşır. accessibilityState disabled/busy, loading'de Spinner.
 */
export function SubmitButton({ label, onPress, disabled = false, loading = false, icon, style }: SubmitButtonProps) {
  const { colors, resolved } = useTheme();
  const isDisabled = disabled || loading;
  // Koyu temada beyaz blok yerine lime (Button primary ile aynı kural).
  const dark = resolved === 'dark';
  const bg = dark ? colors.accent : colors.primary;
  const fg = dark ? colors.onAccent : colors.onPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg },
        disabled && !loading && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <Spinner color={fg} />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} size={18} color={fg} strokeWidth={2.2} /> : null}
          <Text variant="labelMd" numberOfLines={1} style={[styles.label, { color: fg }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  label: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  disabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.85,
  },
});
