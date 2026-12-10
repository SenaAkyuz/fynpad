import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';

import { EASE_OUT } from '@/components/ui/MotionPressable';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/useTheme';

export type DonutSegment = { value: number; color: string; label: string };

export type DonutChartProps = {
  segments: DonutSegment[];
  /** dış çap */
  size: number;
  /** halka kalınlığı */
  strokeWidth: number;
  /** ortada büyük metin (örn. "₺12,8B") */
  centerLabel?: string;
  /** ortada, büyük metnin altında küçük metin (örn. "Toplam") */
  centerSubLabel?: string;
  /** Segmentler arası boşluk (px, yay uzunluğu). Varsayılan 3 (maket); tek segmentte boşluk yok. */
  gap?: number;
  /** Halka zemini rengi (varsayılan surfaceContainer). */
  trackColor?: string;
  /** Ekran okuyucu etiketi (grafiğin tamamı için). */
  accessibilityLabel?: string;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Tek dilim: halka saat yönünde dolarken (progress 0→1) kendi yay aralığına gelince çizilir.
 * Yalnız SVG dash değeri UI thread'de değişir; düzen hesaplanmaz.
 */
function Segment({
  progress,
  cx,
  cy,
  r,
  stroke,
  strokeWidth,
  circumference,
  start,
  drawn,
}: {
  progress: SharedValue<number>;
  cx: number;
  cy: number;
  r: number;
  stroke: string;
  strokeWidth: number;
  circumference: number;
  /** Yayın başladığı nokta (çevre uzunluğu cinsinden). */
  start: number;
  /** Tam çizildiğindeki yay uzunluğu. */
  drawn: number;
}) {
  const animatedProps = useAnimatedProps(() => {
    const sweep = progress.get() * circumference;
    const d = Math.min(drawn, Math.max(0, sweep - start));
    return { strokeDasharray: [d, circumference - d] };
  });
  return (
    <AnimatedCircle
      cx={cx}
      cy={cy}
      r={r}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDashoffset={-start}
      strokeLinecap="butt"
      fill="none"
      animatedProps={animatedProps}
    />
  );
}

/**
 * react-native-svg ile donut (maket): açık gri zemin halkası, düz uçlu (butt) segmentler, aralarında
 * 3px boşluk, gölge/parıltı yok. Segment açısı = (value / total) * 360; -90° döndürülerek üstten
 * başlar. Orta etiket (15/600 değer + 11 alt etiket) RN Text ile ortalanır.
 */
export function DonutChart({
  segments,
  size,
  strokeWidth,
  centerLabel,
  centerSubLabel,
  gap = 3,
  trackColor,
  accessibilityLabel,
}: DonutChartProps) {
  const { colors } = useTheme();
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const visible = segments.filter((s) => s.value > 0);
  const total = visible.reduce((s, seg) => s + seg.value, 0) || 1;
  const segGap = visible.length > 1 ? gap : 0;
  const valueSize = size < 130 ? 15 : 18;
  const innerWidth = size - strokeWidth * 2 - 14;

  // Açılış hareketi: veri gelince ve değişince halka üstten saat yönünde dolar (azaltılmış
  // harekette anında tam çizilir).
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  const signature = visible.map((v) => `${v.label}:${v.value}`).join('|');
  useEffect(() => {
    if (reduceMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(withDelay(80, withTiming(1, { duration: 620, easing: EASE_OUT })));
  }, [signature, reduceMotion, progress]);

  let offset = 0;

  return (
    <View
      style={{ width: size, height: size }}
      accessible={!!accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width={size} height={size}>
        <G rotation={-90} originX={cx} originY={cy}>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={trackColor ?? colors.surfaceContainer}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {visible.map((seg, i) => {
            const len = (seg.value / total) * circumference;
            const drawn = Math.max(len - segGap, 0.5);
            const node = (
              <Segment
                key={`${seg.label}-${i}`}
                progress={progress}
                cx={cx}
                cy={cy}
                r={r}
                stroke={seg.color}
                strokeWidth={strokeWidth}
                circumference={circumference}
                start={offset}
                drawn={drawn}
              />
            );
            offset += len;
            return node;
          })}
        </G>
      </Svg>

      <View style={styles.center} pointerEvents="none">
        {centerLabel ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={1.15}
            style={[
              styles.centerLabel,
              {
                color: colors.onSurface,
                fontSize: valueSize,
                lineHeight: Math.round(valueSize * 1.25),
                maxWidth: innerWidth,
              },
            ]}
          >
            {centerLabel}
          </Text>
        ) : null}
        {centerSubLabel ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            style={[styles.centerSub, { color: colors.onSurfaceVariant, maxWidth: innerWidth }]}
          >
            {centerSubLabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centerLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  centerSub: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 11,
    lineHeight: 14,
  },
});
