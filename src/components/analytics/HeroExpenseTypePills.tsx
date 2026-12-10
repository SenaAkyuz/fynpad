import * as Haptics from 'expo-haptics';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import type { ExpenseType } from '@/lib/analytics';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type HeroExpenseTypePillsProps = {
  options: { value: ExpenseType; label: string }[];
  value: ExpenseType;
  onChange: (value: ExpenseType) => void;
};

/**
 * Gider tipi filtresi (Tümü / Sabit / Değişken) — koyu hero için küçük hap izi. Seçili hap hero'daki
 * tüm seçimlerle aynı: beyaz zemin + mürekkep yazı (HeroCurrencyPills, dönem segmenti); lime yalnız
 * marka ve ana eylem için.
 */
export function HeroExpenseTypePills({ options, value, onChange }: HeroExpenseTypePillsProps) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: colors.heroContainer }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <MotionPressable scaleTo={PRESS_SCALE.button}
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => {
              if (!active) void Haptics.selectionAsync();
              onChange(o.value);
            }}
            style={[styles.pill, active && { backgroundColor: colors.onHero }]}
          >
            <Text variant="labelSm" numberOfLines={1} style={{ color: active ? colors.hero : colors.onHeroVariant }}>
              {o.label}
            </Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.full,
    gap: 2,
    flexShrink: 1,
  },
  pill: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
});
