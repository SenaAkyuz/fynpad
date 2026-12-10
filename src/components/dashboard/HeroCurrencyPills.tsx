import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { ViewCurrency } from '@/stores/useAppStore';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type HeroCurrencyPillsProps = {
  /** Kayıtlarda gerçekten bulunan para birimleri (bkz. lib/currencyScope → distinctCurrencies). */
  currencies: Currency[];
  value: ViewCurrency;
  onChange: (view: ViewCurrency) => void;
  /**
   * "Tümü" hapı: dönüştürülmüş genel toplam. Premium değilse kilitli görünür ve dokununca
   * `onLockedAll` (abonelik ekranı) çağrılır.
   */
  allLocked?: boolean;
  onLockedAll?: () => void;
  /** Sonda "Tümü" hapı (varsayılan açık). */
  showAll?: boolean;
};

/**
 * Koyu hero'ya uyan küçük para birimi hapları. Yalnızca kullanıcının birden fazla para biriminde
 * kaydı varsa görünür; her para biriminin toplamı ayrı seçilir, sonda "Tümü" (Premium) durur.
 * Seçili hap hero'daki tüm seçimlerle aynı: beyaz zemin + mürekkep yazı; kilit ikonu Premium'u söyler.
 */
export function HeroCurrencyPills({
  currencies,
  value,
  onChange,
  allLocked = false,
  onLockedAll,
  showAll = true,
}: HeroCurrencyPillsProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  if (currencies.length < 2) {
    return null;
  }
  const items: ViewCurrency[] = showAll ? [...currencies, 'ALL'] : [...currencies];

  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: colors.heroContainer }]}>
      {items.map((c) => {
        const active = c === value;
        const isAll = c === 'ALL';
        const fg = active ? colors.hero : colors.onHeroVariant;
        return (
          <MotionPressable scaleTo={PRESS_SCALE.button}
            key={c}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={isAll ? t('currencies.all') : c}
            hitSlop={{ top: 10, bottom: 10 }}
            onPress={() => {
              if (isAll && allLocked) {
                onLockedAll?.();
                return;
              }
              if (!active) void Haptics.selectionAsync();
              onChange(c);
            }}
            style={[styles.pill, active && { backgroundColor: colors.onHero }]}
          >
            {isAll && allLocked ? <Icon name="lock" size={11} color={fg} strokeWidth={2.2} /> : null}
            <Text variant="labelSm" style={{ color: fg }}>
              {isAll ? t('currencies.all') : c}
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
  },
  pill: {
    flexDirection: 'row',
    gap: 4,
    minWidth: 40,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
