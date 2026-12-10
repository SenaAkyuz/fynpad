import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

const GLYPH = 22;

/** NavRow'lu ListGroup'ta ayırıcı girintisi: metin hizasından başlar. */
export const NAV_ROW_INSET = spacing.lg + GLYPH + 14;

/**
 * Gezinme satırı (Takvim, Özet, Net varlık, Borçlar, Abonelikler). Sistem ikonu olduğu için
 * Ayarlar listesiyle aynı dil: karosuz, ikincil mürekkep glif + etiket + chevron.
 */
export function NavRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <MotionPressable scaleTo={PRESS_SCALE.row}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.navRow, pressed && { backgroundColor: colors.surfaceContainer }]}
    >
      <View style={styles.glyph}>
        <Icon name={icon} size={20} color={colors.onSurfaceVariant} strokeWidth={1.9} />
      </View>
      <Text variant="bodyMd" numberOfLines={2} style={[styles.flex, styles.navLabel]}>
        {label}
      </Text>
      <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  glyph: { width: GLYPH, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  navLabel: { fontFamily: 'Geist_500Medium', fontWeight: '500' },
});
