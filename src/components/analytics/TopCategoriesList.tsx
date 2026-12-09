import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatPercent } from '@/components/dashboard/CategoryBreakdown';
import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Text } from '@/components/ui/Text';
import type { TopCategory } from '@/lib/analytics';
import { categoryLabel } from '@/lib/categories';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Currency, Locale } from '@/types';

export type TopCategoriesListProps = {
  items: TopCategory[];
  categories: Category[];
  currency: Currency;
  locale: Locale;
};

/** Çubuk genişliği: toplam harcamadaki pay (çok küçük paylar da görünür kalsın). */
const barWidth = (percent: number) => `${Math.max(Math.min(percent, 100), 3)}%` as const;

/**
 * En çok harcanan kategoriler: 1. kategori mürekkep "öne çıkan" kart (lime ikon, büyük tutar,
 * lime pay çubuğu + yüzde, "#1" rozeti); kalanlar beyaz grupta sıra numaralı satırlar
 * (numara · ikon · ad · tutar, altında mürekkep pay çubuğu + yüzde).
 */
export function TopCategoriesList({ items, categories, currency, locale }: TopCategoriesListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const sorted = useMemo(() => [...items].sort((a, b) => b.total - a.total), [items]);

  if (sorted.length === 0) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
        <CategoryIcon icon="bar-chart" tone="neutral" size={44} />
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.emptyText} numberOfLines={1}>
          {t('analytics.empty.noTransactions')}
        </Text>
      </View>
    );
  }

  const [first, ...rest] = sorted;
  const firstCat = byId.get(first.categoryId);
  const nameOf = (cat?: Category) => (cat ? categoryLabel(cat, t) : t('dashboard.categories.other'));

  return (
    <View style={styles.wrap}>
      <View style={[styles.feature, { backgroundColor: colors.hero }]}>
        <View style={styles.featureTop}>
          <CategoryIcon icon={firstCat?.icon} size={44} selected />
          <Text numberOfLines={1} style={[styles.featureName, { color: colors.onHero }]}>
            {nameOf(firstCat)}
          </Text>
          <View style={[styles.rankPill, { backgroundColor: colors.heroContainer }]}>
            <Text style={[styles.rankPillText, { color: colors.accent }]}>#1</Text>
          </View>
        </View>

        <AmountText
          amount={first.total}
          currency={currency}
          locale={locale}
          size={36}
          color={colors.onHero}
          dimColor={colors.onHeroVariant}
        />

        <View style={styles.barRow}>
          <View style={[styles.track, { backgroundColor: colors.heroContainer }]}>
            <View style={[styles.fill, { width: barWidth(first.percent), backgroundColor: colors.accent }]} />
          </View>
          <Text style={[styles.featurePct, { color: colors.accent }]} numberOfLines={1}>
            {formatPercent(first.percent, locale)}
          </Text>
        </View>
      </View>

      {rest.length > 0 ? (
        <View style={[styles.list, { backgroundColor: colors.surfaceContainerLowest }]}>
          {rest.map((item, i) => {
            const cat = byId.get(item.categoryId);
            return (
              <Fragment key={item.categoryId}>
                {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.surfaceContainerHigh }]} /> : null}
                <View style={styles.row}>
                  <Text style={[styles.rank, { color: colors.outline }]}>{i + 2}</Text>
                  <CategoryIcon icon={cat?.icon} tone="neutral" size={40} />
                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
                        {nameOf(cat)}
                      </Text>
                      <AmountText
                        amount={item.total}
                        currency={currency}
                        locale={locale}
                        size={15}
                        shrinkToFit
                        style={styles.amount}
                      />
                    </View>
                    <View style={styles.barRow}>
                      <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
                        <View
                          style={[styles.fill, { width: barWidth(item.percent), backgroundColor: colors.onSurface }]}
                        />
                      </View>
                      <Text style={[styles.pct, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                        {formatPercent(item.percent, locale)}
                      </Text>
                    </View>
                  </View>
                </View>
              </Fragment>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  feature: {
    borderRadius: 24,
    padding: 18,
    gap: 14,
  },
  featureTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  featureName: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  rankPill: {
    height: 28,
    minWidth: 40,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankPillText: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  featurePct: {
    minWidth: 40,
    textAlign: 'right',
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  list: {
    borderRadius: 20,
    paddingVertical: 4,
  },
  divider: {
    height: 1,
    marginLeft: 98,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rank: {
    width: 20,
    textAlign: 'center',
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  name: {
    flex: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  amount: {
    flexShrink: 1,
    maxWidth: '55%',
  },
  pct: {
    minWidth: 36,
    textAlign: 'right',
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
  },
  emptyText: {
    flex: 1,
  },
});
