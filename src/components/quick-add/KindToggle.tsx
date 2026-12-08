import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { CategoryKind } from '@/types';

export type KindToggleProps = {
  value: CategoryKind;
  onChange: (kind: CategoryKind) => void;
  /**
   * 'hero': mürekkep kart üstünde koyu ray; seçili Gider lime hap + mürekkep metin,
   * seçili Gelir yeşil hap + beyaz metin (kayan geçiş). Varsayılan (QuickAdd maketi): #EDEEF0 ray,
   * seçili segment mürekkep hap + beyaz 14/600 metin, seçili olmayan soluk 14/500; ikonsuz.
   */
  tone?: 'default' | 'hero';
  /**
   * Verilirse üçüncü segment olarak "Transfer" görünür. Seçim değeri değiştirmez; yalnızca bu
   * geri çağrıyı çalıştırır (transfer ayrı ekranda girilir, gelir/gider değildir).
   */
  onTransferPress?: () => void;
};

type ToggleValue = CategoryKind | 'transfer';

const PAD = 4;
const HEIGHT = 44;
/** Maket: 4 iç boşluk + 32 segment + 4 = 40. */
const PLAIN_HEIGHT = 40;

/**
 * Gider / Gelir seçici. Sıra tasarımdaki gibi önce Gider (en sık kullanılan). Haptik seçim.
 */
export function KindToggle({ value, onChange, tone = 'default', onTransferPress }: KindToggleProps) {
  const { t } = useTranslation();

  const options: { value: ToggleValue; label: string; icon: IconName }[] = [
    { value: 'expense', label: t('quickAdd.kindExpense'), icon: 'arrow-up' },
    { value: 'income', label: t('quickAdd.kindIncome'), icon: 'arrow-down' },
  ];
  if (onTransferPress) {
    options.push({ value: 'transfer', label: t('transfer.title'), icon: 'arrow-left-right' });
  }

  return (
    <SlidingKindToggle
      options={options}
      value={value}
      onChange={(next) => (next === 'transfer' ? onTransferPress?.() : onChange(next))}
      hero={tone === 'hero'}
    />
  );
}

function SlidingKindToggle({
  options,
  value,
  onChange,
  hero,
}: {
  options: { value: ToggleValue; label: string; icon: IconName }[];
  value: CategoryKind;
  onChange: (kind: ToggleValue) => void;
  hero: boolean;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const tileWidth = trackWidth > 0 ? (trackWidth - PAD * 2) / options.length : 0;
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const income = value === 'income';
  const height = hero ? HEIGHT : PLAIN_HEIGHT;
  const trackBg = hero ? colors.heroContainer : colors.surfaceContainer;
  // Düz (hero dışı) seçili hap: uygulamadaki diğer seçicilerle aynı lime vurgu (iki temada).
  const tileBg = hero ? (income ? colors.secondary : colors.accent) : colors.accent;
  const tileFg = hero ? (income ? colors.onSecondary : colors.onAccent) : colors.onAccent;
  const idleFg = hero ? colors.onHeroVariant : colors.onSurfaceVariant;

  const tx = useSharedValue(0);
  useEffect(() => {
    tx.value = reduceMotion ? index * tileWidth : withTiming(index * tileWidth, { duration: 220 });
  }, [index, tileWidth, tx, reduceMotion]);
  const tileStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.track, { height, backgroundColor: trackBg }]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
    >
      {tileWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.tile, tileStyle, { width: tileWidth, height: height - PAD * 2, backgroundColor: tileBg }]}
        />
      ) : null}
      {options.map((o) => {
        const active = o.value === value;
        const fg = active ? tileFg : idleFg;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={styles.segment}
            onPress={() => {
              if (!active) void Haptics.selectionAsync();
              onChange(o.value);
            }}
          >
            {hero ? <Icon name={o.icon} size={16} color={fg} strokeWidth={2.2} /> : null}
            <Text
              variant="labelMd"
              numberOfLines={1}
              style={[hero || active ? styles.label : null, { color: fg }]}
            >
              {o.label}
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
    borderRadius: radii.full,
    padding: PAD,
  },
  tile: {
    position: 'absolute',
    top: PAD,
    left: PAD,
    borderRadius: radii.full,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  label: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
});
