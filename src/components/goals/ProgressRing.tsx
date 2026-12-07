import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

export type ProgressRingProps = {
  /** 0-100 (dışı clamp edilir). */
  percent: number;
  /** Dış çap. */
  size: number;
  /** Halka kalınlığı. */
  stroke?: number;
  color: string;
  trackColor: string;
  /** Halkanın ortasına çizilen içerik (yüzde, ikon…). */
  children?: ReactNode;
};

/**
 * Hedef ilerleme halkası (react-native-svg). Zemin halkası + yuvarlak uçlu ilerleme yayı, üstten
 * başlar. Gölge/gradyan yok. %0'da yay çizilmez (yuvarlak uç nokta gibi görünmesin).
 */
export function ProgressRing({ percent, size, stroke = 7, color, trackColor, children }: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const dash = (clamped / 100) * circumference;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={trackColor} strokeWidth={stroke} fill="none" />
        {clamped > 0 ? (
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap={clamped >= 100 ? 'butt' : 'round'}
            strokeDasharray={`${dash} ${circumference}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </Svg>
      {children ? <View style={styles.center}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
