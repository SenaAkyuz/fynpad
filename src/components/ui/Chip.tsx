import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** İkon rengi (seçili değilken), ör. kategori rengi. */
  iconColor?: string;
  /** Etiketin sağında küçük ikon (ör. açılır filtre için chevron-down). */
  trailingIcon?: IconName;
  disabled?: boolean;
  /**
   * 'outline' (varsayılan): seçili değilken beyaz + ince kenar (kâğıt sayfalar).
   * 'filled': seçili değilken #EDEEF0 dolgu, kenarsız (beyaz sheet'ler / kâğıt gruplar).
   */
  tone?: 'outline' | 'filled';
  /**
   * 'choice' (varsayılan): form seçimi (tür, sıklık, para birimi, hazır tutar). Seçili = lime
   * dolgu + mürekkep metin.
   * 'filter': ekran içi görünüm filtresi (dönem / para birimi kapsamı / liste filtresi). Seçili =
   * nötr dolgu (açık temada mürekkep, koyu temada açık hap), lime kullanılmaz.
   */
  kind?: 'choice' | 'filter';
  /** Tek seçimli grup içinde 'radio' (grup `accessibilityRole="radiogroup"`), aksi halde 'button'. */
  role?: 'button' | 'radio';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const HEIGHT = 38;
/** 38pt hap + 5pt hitSlop → 48pt dokunma alanı (Android önerisi; iOS 44pt'yi de karşılar). */
const HIT_SLOP = 5;

/**
 * Uygulamanın tek seçim hapı (form seçimleri ve ekran filtreleri). Devre dışıyken `disabled`
 * token çifti kullanılır.
 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  iconColor,
  trailingIcon,
  disabled,
  tone = 'outline',
  kind = 'choice',
  role = 'button',
  accessibilityLabel,
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const filter = kind === 'filter';
  const selectedBg = filter ? colors.onSurface : colors.accent;
  const selectedFg = filter ? colors.surfaceContainerLowest : colors.onAccent;
  const showDisabled = disabled && !selected;
  const fg = selected ? selectedFg : showDisabled ? colors.onDisabled : colors.onSurface;
  return (
    <MotionPressable scaleTo={PRESS_SCALE.button}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={role === 'radio' ? { checked: selected, disabled } : { selected, disabled }}
      disabled={disabled}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: selectedBg, borderColor: selectedBg }
          : showDisabled
            ? { backgroundColor: colors.disabled, borderColor: colors.disabled }
            : tone === 'filled'
              ? { backgroundColor: colors.surfaceContainer, borderColor: colors.surfaceContainer }
              : { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.outlineVariant },
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon ? (
        <Icon name={icon} size={16} color={selected || showDisabled ? fg : (iconColor ?? fg)} strokeWidth={2} />
      ) : null}
      <Text variant="labelMd" style={[styles.label, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {trailingIcon ? <Icon name={trailingIcon} size={14} color={fg} strokeWidth={1.9} /> : null}
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    minHeight: HEIGHT,
    paddingHorizontal: spacing.lg - 2,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  label: { flexShrink: 1 },
  pressed: { opacity: 0.8 },
});
