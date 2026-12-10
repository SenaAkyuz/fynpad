import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';

export type SubscriptionGrowthChartProps = {
  data: { month: string; total: number }[];
  locale: Locale;
};

const BAR_AREA_HEIGHT = 118;

function monthLabel(monthStr: string, locale: Locale): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    month: 'short',
  }).format(d);
}

/**
 * Abonelik büyüme grafiği (maket): son N ay sütunları. Güncel ay (en sağdaki) mürekkep, diğerleri
 * açık gri karo zemini. Ay etiketleri kartın içinde, sütunların altında.
 */
export function SubscriptionGrowthChart({ data, locale }: SubscriptionGrowthChartProps) {
  const { colors } = useTheme();
  const max = Math.max(...data.map((d) => d.total), 0);

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
      {data.map((d, i) => {
        const isCurrent = i === data.length - 1;
        const pct = max > 0 ? d.total / max : 0;
        const height = Math.max(pct * 100, 4);
        return (
          <View key={d.month} style={styles.slot}>
            <View style={styles.barArea}>
              <View
                style={[
                  styles.bar,
                  {
                    height: `${height}%`,
                    backgroundColor: isCurrent ? colors.onSurface : colors.surfaceContainer,
                  },
                ]}
              />
            </View>
            <Text
              variant="labelSm"
              color={isCurrent ? 'onSurface' : 'onSurfaceVariant'}
              numberOfLines={1}
              style={[styles.label, !isCurrent && styles.labelRegular]}
            >
              {monthLabel(d.month, locale)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingTop: 18,
    paddingHorizontal: spacing.lg,
    paddingBottom: 14,
    borderRadius: radii.xl - 4,
  },
  slot: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
  },
  barArea: {
    width: '100%',
    height: BAR_AREA_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 30,
    borderRadius: spacing.sm,
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  labelRegular: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
  },
});
