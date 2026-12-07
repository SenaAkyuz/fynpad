import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

export type HeroCurrencyPillsProps = {
  /** Kayıtlarda gerçekten bulunan para birimleri (bkz. lib/currencyScope → distinctCurrencies). */
  currencies: Currency[];
  value: Currency;
  onChange: (currency: Currency) => void;
};

/**
 * CurrencyScopeSelector'ın koyu hero'ya uyan küçük hap sürümü. Aynı kural: yalnızca
 * kullanıcının **birden fazla** para biriminde kaydı varsa görünür; yalnızca var olan
 * para birimleri listelenir.
 */
export function HeroCurrencyPills({ currencies, value, onChange }: HeroCurrencyPillsProps) {
  const { colors } = useTheme();
  if (currencies.length < 2) {
    return null;
  }

  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: colors.heroContainer }]}>
      {currencies.map((c) => {
        const active = c === value;
        return (
          <Pressable
            key={c}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => {
              if (!active) void Haptics.selectionAsync();
              onChange(c);
            }}
            style={[styles.pill, active && { backgroundColor: colors.onHero }]}
          >
            <Text variant="labelSm" style={{ color: active ? colors.hero : colors.onHeroVariant }}>
              {c}
            </Text>
          </Pressable>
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
  },
  pill: {
    minWidth: 40,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
