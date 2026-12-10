import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { ON_INK_POSITIVE } from '@/components/analytics/HeroStatTile';
import { EASE_OUT } from '@/components/ui/MotionPressable';
import { Text } from '@/components/ui/Text';
import type { CashFlowBucket } from '@/lib/analytics';
import { useTheme } from '@/theme/useTheme';

export type CashFlowChartProps = {
  data: CashFlowBucket[];
  height?: number;
  /** Grafiğin erişilebilirlik etiketi (ör. "Nakit akışı · sabit giderler"). */
  title?: string;
};

const MAX_LABELS = 6;
const LABEL_W = 40;
const STUB_H = 2;
/**
 * Sıfırdan büyük çubuğun en az yüksekliği (grafik yüksekliğinin %10'u, en az 8 pt). Gelir çok
 * büyükken gider çubukları boş günlerin köküyle karışıp kayboluyordu; artık her zaman seçilir.
 */
const minBarH = (height: number) => Math.max(8, Math.round(height * 0.1));

/** Çubuk: veri gelince ve dönem değişince tabandan yükselir (transform, UI thread). */
function Bar({
  progress,
  width,
  height,
  radius,
  color,
}: {
  progress: SharedValue<number>;
  width: number;
  height: number;
  radius: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * height }],
  }));
  return (
    <View style={{ width, height, borderRadius: radius, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1, borderRadius: radius, backgroundColor: color }, style]} />
    </View>
  );
}

/** Hangi etiket index'lerinin gösterileceği (kalabalıksa seyreltilir). */
function visibleLabelIndices(n: number): Set<number> {
  if (n <= MAX_LABELS) return new Set(Array.from({ length: n }, (_, i) => i));
  const step = (n - 1) / (MAX_LABELS - 1);
  const set = new Set<number>();
  for (let i = 0; i < MAX_LABELS; i++) set.add(Math.round(i * step));
  return set;
}

/**
 * Nakit akışı — koyu hero üstünde çift çubuk grafik: her dönem dilimi için yeşil gelir + lime gider
 * çubuğu. Veri olmayan dilimler ince heroContainer kökü olarak görünür (boş dönem de tasarlanmış durur).
 * Lejant hero'daki etiket noktalarıdır (lime "Toplam harcama", yeşil "Gelir"). Genişlik ölçülerek
 * çubuk kalınlığı dilim sayısına göre ayarlanır (31 gün → ince, 12 ay → kalın).
 */
export function CashFlowChart({ data, height = 84, title }: CashFlowChartProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  // Giriş hareketi: veri imzası değişince (dönem değişti) çubuklar tabandan yeniden yükselir.
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  const signature = data.map((d) => `${d.date}:${d.income}:${d.expense}`).join('|');
  useEffect(() => {
    if (reduceMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(withDelay(60, withTiming(1, { duration: 480, easing: EASE_OUT })));
  }, [signature, reduceMotion, progress]);

  const n = data.length;
  const max = Math.max(0, ...data.map((d) => Math.max(d.income, d.expense)));
  const slot = n > 0 && width > 0 ? width / n : 0;
  const barW = Math.max(2, Math.min(10, Math.floor(slot * 0.34)));
  const pairGap = slot >= 14 ? 2 : 1;
  const radius = Math.min(barW / 2, 4);
  const labelVisible = visibleLabelIndices(n);

  const barH = (v: number) => (v > 0 && max > 0 ? Math.max(minBarH(height), (v / max) * height) : STUB_H);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={title}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <View style={[styles.plot, { height }]}>
        {slot > 0
          ? data.map((b) => (
              <View key={b.date} style={[styles.slot, { gap: pairGap }]}>
                <Bar
                  progress={progress}
                  width={barW}
                  height={barH(b.income)}
                  radius={radius}
                  color={b.income > 0 ? ON_INK_POSITIVE : colors.heroContainer}
                />
                <Bar
                  progress={progress}
                  width={barW}
                  height={barH(b.expense)}
                  radius={radius}
                  color={b.expense > 0 ? colors.accent : colors.heroContainer}
                />
              </View>
            ))
          : null}
      </View>

      <View style={styles.labels}>
        {slot > 0
          ? data.map((b, i) => {
              if (!labelVisible.has(i)) return null;
              const x = slot * (i + 0.5);
              const left = Math.min(Math.max(x - LABEL_W / 2, 0), width - LABEL_W);
              return (
                <View key={b.date} style={[styles.labelSlot, { left }]}>
                  <Text numberOfLines={1} style={[styles.labelText, { color: colors.onHeroVariant }]}>
                    {b.label}
                  </Text>
                </View>
              );
            })
          : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  slot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  labels: {
    height: 16,
    marginTop: 8,
  },
  labelSlot: {
    position: 'absolute',
    top: 0,
    width: LABEL_W,
    alignItems: 'center',
  },
  labelText: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 11,
    lineHeight: 14,
  },
});
