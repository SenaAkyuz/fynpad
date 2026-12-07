import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { TopCategory } from '@/lib/analytics';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Currency, Locale } from '@/types';

export type TopCategoriesListProps = {
  items: TopCategory[];
  categories: Category[];
  currency: Currency;
  locale: Locale;
};

/**
 * En çok harcanan kategoriler: tek beyaz kart; satır başına yuvarlak nötr ikon + ad, tutar + %,
 * altında oransal ince bar (en büyük kategori mürekkep, diğerleri gri; en büyüğe göre ölçekli).
 */
export function TopCategoriesList({ items, categories, currency, locale }: TopCategoriesListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const maxPercent = Math.max(0, ...items.map((i) => i.percent)) || 1;

  if (items.length === 0) {
    return (
      <View style={[styles.card, styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
        <Text variant="bodyMd" color="onSurfaceVariant">
          {t('analytics.empty.noTransactions')}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
      {items.map((item, index) => {
        const cat = byId.get(item.categoryId);
        const name = cat ? t(cat.name) : t('dashboard.categories.other');
        const fill = index === 0 ? colors.onSurface : colors.onSurfaceVariant;
        const width = Math.min((item.percent / maxPercent) * 99, 100);
        return (
          <View key={item.categoryId} style={styles.row}>
            <View style={styles.top}>
              <View style={[styles.iconBox, { backgroundColor: colors.surfaceContainer }]}>
                <Icon name={(cat?.icon as IconName) ?? 'more-horizontal'} size={17} color={colors.onSurface} />
              </View>
              <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
                {name}
              </Text>
              <AmountText amount={item.total} currency={currency} locale={locale} size={15} />
              <Text style={[styles.pct, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                {`%${item.percent.toFixed(0)}`}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
              <View style={[styles.fill, { width: `${width}%`, backgroundColor: fill }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    paddingVertical: spacing.xs,
  },
  row: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flex: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  pct: {
    width: 40,
    textAlign: 'right',
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 17,
  },
  track: {
    height: 6,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
});
