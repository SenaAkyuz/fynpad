import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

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
  /** Segmentler arası boşluk (px, yay uzunluğu). Varsayılan 3; tek segmentte boşluk yok. */
  gap?: number;
  /** Halka zemini rengi (varsayılan surfaceContainer). */
  trackColor?: string;
};

/**
 * react-native-svg ile ince donut: açık gri zemin halkası, segmentler arası küçük boşluk,
 * butt linecap, gölge/parıltı yok. Segment açısı = (value / total) * 360; -90° döndürülerek
 * üstten başlar. Ortada değer (üstte) + küçük etiket (altta).
 */
export function DonutChart({
  segments,
  size,
  strokeWidth,
  centerLabel,
  centerSubLabel,
  gap = 3,
  trackColor,
}: DonutChartProps) {
  const { colors } = useTheme();
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const visible = segments.filter((s) => s.value > 0);
  const total = visible.reduce((s, seg) => s + seg.value, 0) || 1;
  const segGap = visible.length > 1 ? gap : 0;
  const valueSize = size < 140 ? 15 : 18;

  let offset = 0;

  return (
    <View style={{ width: size, height: size }}>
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
              <Circle
                key={`${seg.label}-${i}`}
                cx={cx}
                cy={cy}
                r={r}
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${drawn} ${circumference - drawn}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                fill="none"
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
            variant="labelMd"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.centerLabel,
              { fontSize: valueSize, lineHeight: Math.round(valueSize * 1.25), maxWidth: size - strokeWidth * 2 - 8 },
            ]}
          >
            {centerLabel}
          </Text>
        ) : null}
        {centerSubLabel ? (
          <Text variant="labelSm" color="onSurfaceVariant" style={styles.centerSub}>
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
  },
  centerLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  centerSub: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 11,
    lineHeight: 14,
  },
});
