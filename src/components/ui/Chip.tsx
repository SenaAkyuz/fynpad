import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** İkon rengi (seçili değilken), ör. kategori rengi. */
  iconColor?: string;
  disabled?: boolean;
  /**
   * 'outline' (varsayılan): seçili değilken beyaz + ince kenar (kâğıt sayfalar).
   * 'filled': seçili değilken #EDEEF0 dolgu, kenarsız (beyaz sheet'ler / kâğıt gruplar).
   */
  tone?: 'outline' | 'filled';
  style?: StyleProp<ViewStyle>;
};

/** Hap seçici: seçili = lime dolgu + mürekkep metin (iki temada aynı); değil = beyaz + ince kenar ('filled': gri dolgu). */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  iconColor,
  disabled,
  tone = 'outline',
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const fg = selected ? colors.onAccent : colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: colors.accent, borderColor: colors.accent }
          : tone === 'filled'
            ? { backgroundColor: colors.surfaceContainer, borderColor: colors.surfaceContainer }
            : { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.outlineVariant },
        pressed && { opacity: 0.8 },
        disabled && !selected && { opacity: 0.5 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? fg : (iconColor ?? fg)} strokeWidth={2} /> : null}
      <Text variant="labelMd" style={{ color: fg }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: 38,
    paddingHorizontal: spacing.lg - 2,
    borderRadius: radii.full,
    borderWidth: 1,
  },
});
