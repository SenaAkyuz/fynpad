import { createElement } from 'react';
import { Platform, StyleSheet, View, type PressableProps, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * primary: mürekkep dolgu (dark temada açık), kontrast metin.
 * secondary: yumuşak gri dolgu.
 * outline: şeffaf + ince kenar.
 * danger: gider kırmızısı dolgu.
 * ghost / ghostDanger: dolgusuz metin butonu (ör. "İşlemi sil").
 * Devre dışı: `colors.disabled` zemin + `colors.onDisabled` metin (opaklık kullanılmaz).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'ghostDanger';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  /** loading'de Spinner gösterir + devre dışı bırakır */
  loading?: boolean;
  /** etiketin solunda ikon */
  icon?: IconName;
  href?: string;
  style?: ViewStyle;
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  icon,
  href,
  style,
  disabled,
  ...rest
}: ButtonProps) {
  const { colors, resolved } = useTheme();
  const isDisabled = disabled || loading;
  // Koyu temada birincil buton beyaz blok yerine lime (uygulamanın vurgu rengi) olur.
  const dark = resolved === 'dark';

  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: dark ? { bg: colors.accent, fg: colors.onAccent } : { bg: colors.primary, fg: colors.onPrimary },
    secondary: { bg: colors.surfaceContainerHigh, fg: colors.onSurface },
    outline: { bg: 'transparent', fg: colors.onSurface, border: colors.outlineVariant },
    danger: { bg: colors.tertiary, fg: colors.onTertiary },
    ghost: { bg: 'transparent', fg: colors.onSurface },
    ghostDanger: { bg: 'transparent', fg: colors.tertiary },
  };
  const isGhost = variant === 'ghost' || variant === 'ghostDanger';
  // Devre dışı (yükleniyor hariç): opaklık yerine `disabled` token çifti; dark'ta zeytin tonu oluşmaz.
  // Dolgusuz varyantlar dolgusuz kalır, yalnızca metin soluklaşır.
  const p =
    disabled && !loading
      ? {
          bg: isGhost || variant === 'outline' ? 'transparent' : colors.disabled,
          fg: colors.onDisabled,
          border: variant === 'outline' ? colors.outlineVariant : undefined,
        }
      : palette[variant];

  const buttonStyle = [
    styles.base,
    isGhost && styles.ghost,
    { backgroundColor: p.bg },
    p.border ? { borderWidth: 1, borderColor: p.border } : null,
    style,
  ];

  if (Platform.OS === 'web' && href && !isDisabled) {
    return createElement(
      'a',
      {
        href,
        role: 'button',
        style: {
          ...StyleSheet.flatten(buttonStyle),
          boxSizing: 'border-box',
          cursor: 'pointer',
          display: 'flex',
          borderStyle: p.border ? 'solid' : undefined,
          textDecoration: 'none',
        },
      },
      createElement('span', { style: { color: p.fg, fontSize: 16, fontWeight: 600, lineHeight: '24px' } }, label)
    );
  }

  return (
    <MotionPressable scaleTo={PRESS_SCALE.button}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [...buttonStyle, pressed && styles.pressed]}
      {...rest}
    >
      {loading ? (
        <Spinner color={p.fg} />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} size={19} color={p.fg} strokeWidth={2} /> : null}
          <Text variant="labelMd" style={[styles.label, { color: p.fg }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </MotionPressable>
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
  ghost: {
    minHeight: 48,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  label: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
});
