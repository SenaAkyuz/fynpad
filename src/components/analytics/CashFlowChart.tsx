import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import type { CashFlowBucket } from '@/lib/analytics';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type CashFlowChartProps = {
  data: CashFlowBucket[];
  height?: number;
  /** Kart başlığı (ör. "Nakit akışı"); verilirse lejantla aynı satırda solda gösterilir. */
  title?: string;
};

const PAD_X = 8;
const PAD_TOP = 14;
const PAD_BOTTOM = 10;
const GRID_LINES = 4;
const MAX_LABELS = 7;
const LABEL_W = 48;

type Pt = { x: number; y: number };

function linePath(points: Pt[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x},${p.y}`).join(' ');
}

/** Hangi label index'lerinin gösterileceği (kalabalıksa seyreltilir). */
function visibleLabelIndices(n: number): Set<number> {
  if (n <= MAX_LABELS) return new Set(Array.from({ length: n }, (_, i) => i));
  const step = (n - 1) / (MAX_LABELS - 1);
  const set = new Set<number>();
  for (let i = 0; i < MAX_LABELS; i++) set.add(Math.round(i * step));
  return set;
}

/**
 * Nakit akışı grafiği: beyaz kart; gelir = mürekkep düz çizgi + altında %35 lime alan,
 * gider = kırmızı kesik çizgi; yatay ince ızgara, son gelir noktasında lime halkalı nokta.
 * Gerçek piksel genişliği ölçülerek çizilir (çizgiler/kesikler esnemesin).
 */
export function CashFlowChart({ data, height = 200, title }: CashFlowChartProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);

  const rawMax = Math.max(0, ...data.map((d) => Math.max(d.income, d.expense)));
  const isEmpty = data.length === 0 || rawMax <= 0;

  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const baseY = height - PAD_BOTTOM;
  const xAt = (i: number) =>
    data.length > 1 ? PAD_X + (i / (data.length - 1)) * (width - PAD_X * 2) : width / 2;

  const buildPoints = (key: 'income' | 'expense'): Pt[] => {
    const max = rawMax * 1.1 || 1;
    const yAt = (v: number) => baseY - (v / max) * plotH;
    if (data.length === 1) {
      const y = yAt(data[0][key]);
      // tek bucket (day) → düz çizgi olarak göster
      return [
        { x: PAD_X, y },
        { x: width - PAD_X, y },
      ];
    }
    return data.map((d, i) => ({ x: xAt(i), y: yAt(d[key]) }));
  };

  const ready = !isEmpty && width > 0;
  const incomePts = ready ? buildPoints('income') : [];
  const expensePts = ready ? buildPoints('expense') : [];

  const incomeLine = linePath(incomePts);
  const expenseLine = linePath(expensePts);
  const incomeArea =
    incomePts.length > 1
      ? `${incomeLine} L ${incomePts[incomePts.length - 1].x},${baseY} L ${incomePts[0].x},${baseY} Z`
      : '';

  const labelVisible = visibleLabelIndices(data.length);
  const lastIncome = incomePts[incomePts.length - 1];

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={styles.header}>
        {title ? (
          <Text numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
            {title}
          </Text>
        ) : (
          <View />
        )}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendLine, { backgroundColor: colors.onSurface }]} />
            <Text style={[styles.legendText, { color: colors.onSurfaceVariant }]}>{t('analytics.income')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={styles.legendDashes}>
              <View style={[styles.dash, { backgroundColor: colors.tertiary }]} />
              <View style={[styles.dash, { backgroundColor: colors.tertiary }]} />
            </View>
            <Text style={[styles.legendText, { color: colors.onSurfaceVariant }]}>{t('analytics.expense')}</Text>
          </View>
        </View>
      </View>

      {isEmpty ? (
        <View style={[styles.empty, { height }]}>
          <Text variant="bodyMd" color="onSurfaceVariant">
            {t('analytics.empty.noTransactions')}
          </Text>
        </View>
      ) : (
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View style={{ height }}>
            {ready ? (
              <Svg width={width} height={height}>
                {Array.from({ length: GRID_LINES }, (_, i) => {
                  const y = PAD_TOP + ((i + 1) / GRID_LINES) * plotH;
                  return (
                    <Line
                      key={i}
                      x1={PAD_X}
                      y1={y}
                      x2={width - PAD_X}
                      y2={y}
                      stroke={colors.surfaceContainerHigh}
                      strokeWidth={1}
                    />
                  );
                })}

                {incomeArea ? <Path d={incomeArea} fill={colors.accent} fillOpacity={0.35} /> : null}

                {/* gider — kesik çizgi */}
                <Path
                  d={expenseLine}
                  fill="none"
                  stroke={colors.tertiary}
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  strokeLinejoin="round"
                />
                {/* gelir — mürekkep düz çizgi */}
                <Path
                  d={incomeLine}
                  fill="none"
                  stroke={colors.onSurface}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {lastIncome ? (
                  <Circle
                    cx={lastIncome.x}
                    cy={lastIncome.y}
                    r={5}
                    fill={colors.onSurface}
                    stroke={colors.accent}
                    strokeWidth={3}
                  />
                ) : null}
              </Svg>
            ) : null}
          </View>

          <View style={styles.labels}>
            {width > 0
              ? data.map((b, i) => {
                  if (!labelVisible.has(i)) return null;
                  const x = data.length > 1 ? xAt(i) : width / 2;
                  const left = Math.min(Math.max(x - LABEL_W / 2, 0), width - LABEL_W);
                  return (
                    <View key={b.date} style={[styles.labelSlot, { left }]}>
                      <Text numberOfLines={1} style={[styles.labelText, { color: colors.onSurfaceVariant }]}>
                        {b.label}
                      </Text>
                    </View>
                  );
                })
              : null}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    paddingTop: 18,
    paddingHorizontal: spacing.lg,
    paddingBottom: 10,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    flexShrink: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
  },
  legend: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendLine: {
    width: 14,
    height: 3,
    borderRadius: 2,
  },
  legendDashes: {
    width: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dash: {
    width: 5,
    height: 2,
  },
  legendText: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 17,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  labels: {
    height: 18,
    marginTop: spacing.xs,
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
