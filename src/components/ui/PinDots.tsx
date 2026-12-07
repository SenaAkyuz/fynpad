import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { darkColors } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type PinDotsProps = {
  /** toplam hane sayısı */
  length: number;
  /** girilen hane sayısı */
  current: number;
  /** hata durumu — tüm dots error rengine döner + shake */
  error?: boolean;
  /** 'dark': mürekkep zemin (kilit ekranı) — dolu lime, boş koyu. 'light': kâğıt zemin. */
  tone?: 'light' | 'dark';
};

const DOT_SIZE = 14;

/** Dolu/boş PIN noktaları (kenarsız, düz dolgu). Hata: error rengi + yatay shake (reduce motion'da yok). */
export function PinDots({ length, current, error = false, tone = 'light' }: PinDotsProps) {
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
  const emptyColor = dark ? colors.heroContainer : colors.surfaceContainerHighest;
  // Koyu zeminde açık hata rengi (her iki temada okunur).
  const errorColor = dark ? darkColors.error : colors.error;

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: length, now: current }}
      style={[styles.row, { transform: [{ translateX }] }]}
    >
      {Array.from({ length }).map((_, i) => {
        const filled = i < current;
        return (
          <View
            key={i}
            style={[
              styles.dot,
              {
                backgroundColor: error ? errorColor : filled ? filledColor : emptyColor,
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
    gap: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
});
