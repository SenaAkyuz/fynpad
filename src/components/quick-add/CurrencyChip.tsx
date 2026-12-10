import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type CurrencyChipProps = {
  value: Currency;
  onPress: () => void;
  /** Erişilebilirlik etiketi (ör. "Para Birimi"). */
  label: string;
  /** 'hero': mürekkep kart üstünde koyu hap (heroContainer + açık metin). */
  tone?: 'default' | 'hero';
};

/**
 * Tutarın altındaki kompakt para birimi seçici: `TRY ⌄` hapı.
 * Dokununca projedeki <PreferencePicker /> alt-sheet'i açılır. Görsel 32pt; hitSlop ile
 * dokunma alanı 44pt'ye tamamlanır.
 */
export function CurrencyChip({ value, onPress, label, tone = 'default' }: CurrencyChipProps) {
  const { colors } = useTheme();
  const hero = tone === 'hero';
  const fg = hero ? colors.onHero : colors.onSurface;

  return (
    <View style={styles.wrap}>
      <MotionPressable scaleTo={PRESS_SCALE.button}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        onPress={onPress}
        hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
        style={({ pressed }) => [
          styles.chip,
          {
            backgroundColor: hero
              ? colors.heroContainer
              : pressed
                ? colors.surfaceContainerHigh
                : colors.surfaceContainer,
          },
          hero && pressed && styles.pressed,
        ]}
      >
        <Text variant="labelSm" style={[styles.text, { color: fg }]}>
          {value}
        </Text>
        <Icon name="chevron-down" size={14} color={hero ? colors.onHeroVariant : fg} strokeWidth={1.9} />
      </MotionPressable>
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
  pressed: {
    opacity: 0.75,
  },
  text: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 13,
  },
});
