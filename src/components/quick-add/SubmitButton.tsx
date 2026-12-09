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
  /**
   * Devre dışıyken butonun hemen üstünde gösterilen kısa neden (ör. "Kaydetmek için tutar gir").
   * Yalnızca `disabled` ve yüklenmiyorken görünür.
   */
  disabledHint?: string;
};

/**
 * Form sheet'lerinin ana "Kaydet" butonu (maket: 56pt mürekkep hap, beyaz 16/600 etiket).
 * Devre dışıyken `disabled` token çifti (gri zemin + soluk metin) kullanılır; isteğe bağlı
 * `disabledHint` nedeni butonun üstünde yazar. accessibilityState disabled/busy, loading'de Spinner.
 */
export function SubmitButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
  style,
  disabledHint,
}: SubmitButtonProps) {
  const { colors, resolved } = useTheme();
  const isDisabled = disabled || loading;
  const showDisabled = disabled && !loading;
  // Koyu temada beyaz blok yerine lime (Button primary ile aynı kural).
  const dark = resolved === 'dark';
  const bg = showDisabled ? colors.disabled : dark ? colors.accent : colors.primary;
  const fg = showDisabled ? colors.onDisabled : dark ? colors.onAccent : colors.onPrimary;

  return (
    <>
      {showDisabled && disabledHint ? (
        <Text variant="caption" color="onSurfaceVariant" style={styles.hint} accessibilityLiveRegion="polite">
          {disabledHint}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={showDisabled ? disabledHint : undefined}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        disabled={isDisabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.base,
          { backgroundColor: bg },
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
    </>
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
  hint: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
