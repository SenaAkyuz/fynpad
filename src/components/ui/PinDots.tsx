import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '@/theme/useTheme';

export type PinDotsProps = {
  /** toplam hane sayısı */
  length: number;
  /** girilen hane sayısı */
  current: number;
  /** hata durumu — yatay shake; noktalar rengini korur (maket: hata yalnızca metinle anlatılır) */
  error?: boolean;
  /** 'dark': mürekkep zemin (kilit ekranı) — dolu lime, boş koyu. 'light': kâğıt zemin. */
  tone?: 'light' | 'dark';
  /** nokta çapı (varsayılan 14); aralık çapla orantılı ölçeklenir */
  size?: number;
};

const DOT_SIZE = 14;

/**
 * Dolu/boş PIN noktaları (14pt, kenarsız, düz dolgu). LockScreen.dc.html yanlış-PIN durumu: noktalar
 * dolu lime / boş #232428 kalır, hata yalnızca altındaki kırmızı metinle; burada ek olarak yatay shake
 * (reduce motion'da yok).
 */
export function PinDots({
  length,
  current,
  error = false,
  tone = 'light',
  size = DOT_SIZE,
}: PinDotsProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!error || reduceMotion) {
      return;
    }
    Animated.sequence([
      Animated.timing(shake, {
        toValue: 1,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: -1,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: 1,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: -1,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: 0,
        duration: 50,
        useNativeDriver: true,
      }),
    ]).start();
  }, [error, shake, reduceMotion]);

  const translateX = shake.interpolate({
    inputRange: [-1, 1],
    outputRange: [-8, 8],
  });

  const dark = tone === 'dark';
  const filledColor = dark ? colors.accent : colors.onSurface;
  // Maket: koyu zeminde boş #232428, kâğıtta #E3E4E8.
  const emptyColor = dark ? colors.heroContainer : colors.surfaceContainerHigh;

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: length, now: current }}
      style={[styles.row, { gap: size, transform: [{ translateX }] }]}
    >
      {Array.from({ length }).map((_, i) => {
        const filled = i < current;
        return (
          <View
            key={i}
            style={[
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: filled ? filledColor : emptyColor,
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
