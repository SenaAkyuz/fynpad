import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import type { CurrencyInfo } from '@/components/ui/currencyNote';
import { DonutChart } from '@/components/ui/DonutChart';
import { Icon } from '@/components/ui/Icon';
import { InfoButton } from '@/components/ui/InfoButton';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';
import type { BreakdownSegment } from '@/lib/transactions';
import { CHART_SEQUENCE, chartColor, getTone, toneNameForColor, type Tone, type ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type CategoryBreakdownProps = {
  segments: BreakdownSegment[];
  total: number;
  currency: Currency;
  locale: Locale;
  /**
   * Para birimi kapsamı (bkz. currencyInfo): bilgi başlığın yanındaki (i) içinde açılır (diğer
   * para birimlerindeki giderler satır satır); kur hatası kartın altında görünür uyarı kalır.
   */
  currencyInfo?: CurrencyInfo;
};

/**
 * Kategori renklerini MoneyPad tonlarına eşler; aynı ton ikinci kez gelirse CHART_SEQUENCE
 * sırasındaki ilk kullanılmamış tona düşer (grafikte yan yana iki segment aynı renk olmasın).
 */
export function distinctTones(colorsList: (string | null | undefined)[], dark: boolean): Tone[] {
  const used = new Set<ToneName>();
  return colorsList.map((c) => {
    let name = toneNameForColor(c);
    if (used.has(name)) {
      name = CHART_SEQUENCE.find((n) => !used.has(n)) ?? name;
    }
    used.add(name);
    return getTone(name, dark);
  });
}

/** Yüzde metni: tr "%12", en "12%"; sıfırdan büyük ama 1'in altı "<1". */
export function formatPercent(value: number, locale: Locale): string {
  const n = value > 0 && value < 1 ? '<1' : `${Math.round(value)}`;
  return locale === 'tr' ? `%${n}` : `${n}%`;
}

const DONUT_SIZE = 112;
const DONUT_STROKE = 14;

/**
 * Harcama dağılımı (maket): beyaz kartta solda 112'lik donut (sıra renkleri: mürekkep, lime, gri…),
 * sağda lejant (çerçeveli nokta, ad, tutar). Renkler kategori renginden değil sıradan gelir
 * (chartColor); dar ekranlarda ad kısalır, tutar sığdırılır.
 */
export function CategoryBreakdown({
  segments,
  total,
  currency,
  locale,
  currencyInfo,
}: CategoryBreakdownProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  // "En çok" çipi: nötr zemin + mürekkep (pastel lime tint kaldırıldı).
  const highlight = getTone('neutral', dark);
  // segments büyükten küçüğe sıralı gelir (getBreakdown); "Diğer" kovası her zaman sonda.
  const top = total > 0 ? segments[0] : undefined;
  const topLabel = top
    ? t('dashboard.topCategory', {
        defaultValue: 'En çok: {{name}} {{percent}}',
        name: categoryLabel(top, t),
        percent: formatPercent(top.percent, locale),
      })
    : '';

  const sliceColors = useMemo(() => segments.map((_, i) => chartColor(i, dark)), [segments, dark]);
  // Ortadaki toplam, satırlarla aynı tam tutar (€512,50); yalnız çok büyük tutar kısaltılır.
  const totalText =
    Math.abs(total) < 100_000 ? formatCurrency(total, currency, locale) : formatCompactCurrency(total, currency, locale);

  return (
    <View style={styles.section}>
      <SectionTitle
        title={t('dashboard.spendingBreakdown')}
        info={currencyInfo?.tip ? <InfoButton {...currencyInfo.tip} size={16} /> : undefined}
      />

      <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
        {/* Tek kategoride "En çok" lejantın tek satırını tekrarlar. */}
        {top && segments.length > 1 ? (
          <View
            style={[styles.highlight, { backgroundColor: highlight.bg }]}
            accessible
            accessibilityLabel={topLabel}
          >
            <Icon name="trending-up" size={14} color={highlight.fg} strokeWidth={2.2} />
            <Text numberOfLines={1} style={[styles.highlightText, { color: highlight.fg }]}>
              {topLabel}
            </Text>
          </View>
        ) : null}
        {total > 0 ? (
          <View style={styles.body}>
            <DonutChart
              segments={segments.map((s, i) => ({ value: s.total, color: sliceColors[i], label: s.categoryId }))}
              size={DONUT_SIZE}
              strokeWidth={DONUT_STROKE}
              centerLabel={totalText}
              centerSubLabel={t('dashboard.total')}
              accessibilityLabel={`${t('dashboard.spendingBreakdown')}: ${totalText}`}
            />

            <View style={styles.legend}>
              {segments.map((s, i) => (
                <View
                  key={s.categoryId}
                  style={styles.legendRow}
                  accessible
                  accessibilityLabel={`${categoryLabel(s, t)}, ${formatPercent(s.percent, locale)}`}
                >
                  <View
                    style={[styles.dot, { backgroundColor: sliceColors[i], borderColor: colors.outlineVariant }]}
                  />
                  <Text numberOfLines={1} style={[styles.legendName, { color: colors.onSurface }]}>
                    {categoryLabel(s, t)}
                  </Text>
                  <AmountText
                    amount={s.total}
                    currency={currency}
                    locale={locale}
                    size={14}
                    weight="500"
                    color={colors.onSurface}
                    dimColor={colors.onSurface}
                    shrinkToFit
                    style={styles.legendAmount}
                  />
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.empty}>
            <CategoryIcon icon="wallet" size={48} />
            <Text variant="bodyMd" color="onSurfaceVariant" style={styles.emptyText}>
              {t('dashboard.emptyChart')}
            </Text>
          </View>
        )}
      </View>

      {currencyInfo?.warning ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.warning}>
          {currencyInfo.warning}
        </Text>
      ) : null}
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
  highlight: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    marginBottom: 14,
  },
  highlightText: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 17,
  },
  warning: {
    paddingHorizontal: 4,
    marginTop: -4,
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
    fontSize: 14,
    lineHeight: 18,
  },
  legendAmount: {
    flexShrink: 1,
    maxWidth: '55%',
    textAlign: 'right',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.lg,
  },
  emptyText: {
    textAlign: 'center',
  },
});
