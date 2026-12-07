import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

export type CurrencyChipProps = {
  value: Currency;
  onPress: () => void;
  /** Erişilebilirlik etiketi (ör. "Para Birimi"). */
  label: string;
};

/**
 * Tutarın altındaki kompakt para birimi seçici: `TRY ⌄` hapı.
 * Dokununca projedeki <PreferencePicker /> alt-sheet'i açılır. Görsel 32pt; hitSlop ile
 * dokunma alanı 44pt'ye tamamlanır.
 */
export function CurrencyChip({ value, onPress, label }: CurrencyChipProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        onPress={onPress}
        hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
        style={({ pressed }) => [
          styles.chip,
          { backgroundColor: pressed ? colors.surfaceContainerHighest : colors.surfaceContainerHigh },
        ]}
      >
        <Text variant="labelSm" style={styles.text}>
          {value}
        </Text>
        <Icon name="chevron-down" size={14} color={colors.onSurface} strokeWidth={1.9} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
  },
  text: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 13,
  },
});
