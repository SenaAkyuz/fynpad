import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type SegmentOption = { value: string; label: string };

export type SegmentedControlProps = {
  options: SegmentOption[];
  value: string;
  onChange: (value: string) => void;
  /** 'hero': koyu bakiye alanında kullanılan koyu ray + açık seçili hap. */
  tone?: 'default' | 'hero' | 'ink';
  /**
   * Ray zemini (hero dışında). 'paper' (varsayılan): kâğıt sayfada #E6E7EA ray.
   * 'sheet': beyaz sheet içinde #EDEEF0 ray (maket SubscriptionEdit/QuickAdd).
   */
  surface?: 'paper' | 'sheet';
};

const PAD = 4;
const HEIGHT = 40;

/**
 * Segment seçici: gri ray, seçili segment lime hap + mürekkep yazı (filtre hapları, takvim seçimi
 * ve "+" ile aynı vurgu; açık ve koyu temada aynı kontrast). Hero tonunda koyu ray + açık hap.
 * Seçenekler arası yumuşak kayma, haptik seçim geri bildirimi.
 */
export function SegmentedControl({
  options,
  value,
  onChange,
  tone = 'default',
  surface = 'paper',
}: SegmentedControlProps) {
  const { colors, resolved } = useTheme();
  const hero = tone === 'hero';
  // 'ink' koyu temada beyaz hapa dönüşüyordu; orada da lime kullanılır.
  const ink = tone === 'ink' && resolved !== 'dark';
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);

  const count = options.length;
  const tileWidth = trackWidth > 0 ? (trackWidth - PAD * 2) / count : 0;
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  const tx = useSharedValue(0);
  useEffect(() => {
    tx.value = reduceMotion ? index * tileWidth : withTiming(index * tileWidth, { duration: 220 });
  }, [index, tileWidth, tx, reduceMotion]);

  const tileStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.track,
        {
          backgroundColor: hero
            ? colors.heroContainer
            : surface === 'sheet'
              ? colors.surfaceContainer
              : colors.surfaceContainerHigh,
        },
      ]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
    >
      {tileWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tile,
            tileStyle,
            {
              width: tileWidth,
              backgroundColor: hero ? colors.onHero : ink ? colors.primary : colors.accent,
            },
          ]}
        />
      ) : null}

      {options.map((o) => {
        const active = o.value === value;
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
            <Text
              variant="labelMd"
              numberOfLines={1}
              style={{
                color: hero
                  ? active
                    ? colors.hero
                    : colors.onHeroVariant
                  : active
                    ? ink
                      ? colors.onPrimary
                      : colors.onAccent
                    : colors.onSurfaceVariant,
                fontFamily: active ? 'Geist_600SemiBold' : undefined,
                fontWeight: active ? '600' : undefined,
              }}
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
    height: HEIGHT,
    borderRadius: radii.full,
    padding: PAD,
  },
  tile: {
    position: 'absolute',
    top: PAD,
    left: PAD,
    height: HEIGHT - PAD * 2,
    borderRadius: radii.full,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
