import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { lightColors } from '@/theme/tokens';

export type LogoProps = {
  /** 'dark': koyu zemin üstünde (lime işaret, açık yazı). 'light': açık zemin (siyah işaret). */
  tone?: 'light' | 'dark';
  /** Yazı boyutu; işaret bununla ölçeklenir. */
  size?: number;
  style?: StyleProp<ViewStyle>;
};

export type LogoMarkProps = {
  /** 'dark': koyu zemin üstünde lime işaret. 'light': açık zeminde siyah işaret. */
  tone?: 'light' | 'dark';
  /** İşaretin kenar uzunluğu (pt). */
  size?: number;
};

/**
 * Yalnızca MoneyPad işareti: yuvarlatılmış kare içinde kısalan üç defter çizgisi. Dekoratiftir;
 * yanındaki metin ya da çağıranın erişilebilirlik etiketi anlamı taşır.
 */
export function LogoMark({ tone = 'light', size = 30 }: LogoMarkProps) {
  const ink = lightColors.onSurface;
  const lime = lightColors.accent;
  const markBg = tone === 'dark' ? lime : ink;
  const markLine = tone === 'dark' ? ink : lime;
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30">
      <Rect width={30} height={30} rx={8} fill={markBg} />
      <Line x1={8} y1={10} x2={22} y2={10} stroke={markLine} strokeWidth={2.6} strokeLinecap="round" />
      <Line x1={8} y1={15} x2={18} y2={15} stroke={markLine} strokeWidth={2.6} strokeLinecap="round" />
      <Line x1={8} y1={20} x2={14} y2={20} stroke={markLine} strokeWidth={2.6} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * MoneyPad logosu: yuvarlatılmış kare içinde kısalan üç defter çizgisi + kalın, sıkı wordmark.
 * Marka renkleri temadan bağımsızdır (logo her temada aynı görünür).
 */
export function Logo({ tone = 'light', size = 22, style }: LogoProps) {
  const ink = lightColors.onSurface;
  const textColor = tone === 'dark' ? lightColors.offWhite : ink;
  const m = Math.round(size * 1.36);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="MoneyPad" style={[styles.row, style]}>
      <LogoMark tone={tone} size={m} />
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: 'Geist_700Bold',
          fontWeight: '700',
          fontSize: size,
          lineHeight: Math.round(size * 1.15),
          letterSpacing: -size * 0.045,
          color: textColor,
        }}
      >
        MoneyPad
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
