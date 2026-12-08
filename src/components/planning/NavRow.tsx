import { Pressable, StyleSheet } from 'react-native';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Planlama içindeki gezinme satırı (Takvim, Özetler). */
export function NavRow({
  icon,
  tone,
  label,
  onPress,
}: {
  icon: IconName;
  tone: ToneName;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.navRow, pressed && styles.pressed]}
    >
      <CategoryIcon icon={icon} tone={tone} size={40} />
      <Text variant="labelMd" style={[styles.flex, styles.navLabel]}>
        {label}
      </Text>
      <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    minHeight: 64,
  },
  flex: { flex: 1 },
  navLabel: { fontSize: 15 },
  pressed: { opacity: 0.7 },
});
