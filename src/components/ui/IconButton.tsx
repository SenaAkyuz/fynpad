import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type IconButtonProps = {
  icon: IconName;
  onPress?: () => void;
  accessibilityLabel: string;
  /** 'surface': açık zeminde beyaz daire. 'hero': koyu zeminde koyu daire. 'plain': dolgusuz. */
  tone?: 'surface' | 'hero' | 'plain';
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Yuvarlak ikon butonu (geri, kapat, zil, ‹ › gezinme). 44pt dokunma alanı. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'surface',
  size = 40,
  disabled,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();
  const bg =
    tone === 'hero' ? colors.heroContainer : tone === 'plain' ? 'transparent' : colors.surfaceContainerLowest;
  const fg = tone === 'hero' ? colors.onHero : colors.onSurface;
  return (
    <MotionPressable scaleTo={PRESS_SCALE.icon}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={Math.max(0, (48 - size) / 2)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} color={fg} strokeWidth={2} />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.35 },
});
