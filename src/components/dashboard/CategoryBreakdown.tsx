import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { DonutChart } from '@/components/ui/DonutChart';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { formatCompactCurrency } from '@/lib/format';
import type { BreakdownSegment } from '@/lib/transactions';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type CategoryBreakdownProps = {
  segments: BreakdownSegment[];
  total: number;
  currency: Currency;
  locale: Locale;
};

const DONUT_STROKE = 14;

/** Harcama dağılımı: başlık + beyaz kartta ince donut (solda) ve lejant (sağda). */
export function CategoryBreakdown({ segments, total, currency, locale }: CategoryBreakdownProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  // Dar telefonlarda (≤360) lejanta yer kalsın diye donut biraz küçülür.
  const donutSize = width < 360 ? 96 : 112;

  return (
    <View style={styles.section}>
      <SectionTitle title={t('dashboard.spendingBreakdown')} />

      <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
        {total > 0 ? (
          <View style={styles.body}>
            <DonutChart
              segments={segments.map((s) => ({ value: s.total, color: s.color, label: s.name }))}
              size={donutSize}
              strokeWidth={DONUT_STROKE}
              centerSubLabel={t('dashboard.total')}
              centerLabel={formatCompactCurrency(total, currency, locale)}
            />

            <View style={styles.legend}>
              {segments.map((s) => (
                <View key={s.categoryId} style={styles.legendRow}>
                  <View style={[styles.dot, { backgroundColor: s.color, borderColor: colors.outlineVariant }]} />
                  <Text variant="labelMd" numberOfLines={1} style={styles.legendName}>
                    {t(s.name)}
                  </Text>
                  <AmountText amount={s.total} currency={currency} locale={locale} size={14} weight="500" />
                </View>
              ))}
            </View>
          </View>
        ) : (
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.empty}>
            {t('dashboard.emptyChart')}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  card: {
    borderRadius: 20,
    padding: spacing.lg,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  legend: {
    flex: 1,
    minWidth: 0,
    gap: 10,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendName: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
});
