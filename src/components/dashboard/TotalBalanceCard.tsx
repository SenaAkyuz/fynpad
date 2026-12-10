import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CurrencyTotalLines, type CurrencyLine } from '@/components/CurrencyTotalLines';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { darkColors, radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type TotalBalanceCardProps = {
  balance: number;
  currency: Currency;
  locale: Locale;
  /** dönem net değişim yüzdesi (işaretli) */
  trendPercent: number;
  /** "bu ay" / "this month" gibi dönem etiketi */
  trendLabel: string;
  /** Etiketin sağındaki slot (ör. "‹ Aralık 2026 ›" dönem gezinmesi). */
  periodNav?: ReactNode;
  /** Trend çipini göster (veri yoksa gizlenir). Varsayılan true. */
  showTrend?: boolean;
  /** Trend çipinin sağındaki slot (ör. para birimi seçici). */
  accessory?: ReactNode;
  /** Tutar farklı para birimlerinden kurla çevrilmiş (yaklaşık) mı. */
  approx?: boolean;
  /**
   * "Tümü"nde toplamın durumu: loading → kur bekleniyor (yer tutucu, yerleşim sabit);
   * failed → kur alınamadı (eksik toplam gösterilmez, görünür uyarı). Varsayılan ready.
   */
  status?: 'ready' | 'loading' | 'failed';
  /** "Tümü" (ücretsiz): tek rakam yerine para birimi başına ayrı toplamlar. */
  lines?: CurrencyLine[];
  /** Tutarın altındaki slot (ör. "Tek toplamda gör · Premium"). */
  footer?: ReactNode;
};

/**
 * Koyu hero içindeki dönem neti (seçili dönemin gelir − gideri; net varlık DEĞİL) bloğu: küçük etiket (+ dönem gezinmesi), büyük açık
 * rakam (ondalıklar soluk) ve isteğe bağlı trend çipi. Hero her iki temada koyu olduğu için
 * gelir/gider vurguları koyu palet tonlarından gelir.
 */
export function TotalBalanceCard({
  balance,
  currency,
  locale,
  trendPercent,
  trendLabel,
  periodNav,
  showTrend = true,
  accessory,
  approx = false,
  status = 'ready',
  lines,
  footer,
}: TotalBalanceCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const up = trendPercent >= 0;
  const trendColor = up ? darkColors.secondary : darkColors.tertiary;
  const trendBg = up ? 'rgba(91, 214, 139, 0.14)' : 'rgba(255, 122, 110, 0.14)';
  // Ondalık ayıracı ve yüzde işaretinin yeri dile göre: TR "−%12,3", EN "−12.3%".
  const pctNum = Math.abs(trendPercent).toFixed(1).replace('.', locale === 'tr' ? ',' : '.');
  const sign = up ? '+' : '−';
  const pctText = locale === 'tr' ? `${sign}%${pctNum}` : `${sign}${pctNum}%`;

  return (
    <View>
      <View style={styles.labelRow}>
        <Text variant="labelMd" style={[styles.label, { color: colors.onHeroVariant }]} numberOfLines={1}>
          {approx ? t('dashboard.periodNetApprox', { currency }) : t('dashboard.periodNet')}
        </Text>
        {periodNav}
      </View>

      {lines ? (
        <View style={styles.amount}>
          <CurrencyTotalLines lines={lines} locale={locale} size={40} />
        </View>
      ) : status === 'ready' ? (
        // Kurla çevrilmiş toplam yaklaşıktır: kuruş gösterilmez (değerin kendisi yuvarlanmaz).
        <AmountText
          amount={balance}
          currency={currency}
          locale={locale}
          size={52}
          color={colors.onHero}
          dimColor={darkColors.outline}
          hideDecimals={approx}
          style={styles.amount}
        />
      ) : status === 'loading' ? (
        // Kur gelene kadar eksik toplam yerine aynı yükseklikte yer tutucu: kart zıplamaz.
        <View
          accessible
          accessibilityLabel={t('currencies.fxLoading')}
          style={[styles.amount, styles.skeleton, { backgroundColor: colors.heroContainer }]}
        />
      ) : (
        <View style={[styles.amount, styles.failed]} accessibilityLiveRegion="polite">
          <Text style={[styles.dash, { color: colors.onHeroVariant }]}>—</Text>
          <Text variant="caption" style={{ color: darkColors.tertiary }}>
            {t('currencies.fxFailedTotal')}
          </Text>
        </View>
      )}

      {footer}

      {showTrend || accessory ? (
        <View style={styles.trendRow}>
          {showTrend && status === 'ready' ? (
            // Hap yalnız yüzdeyi gösterir (dar satırda kesilmesin); karşılaştırma ekran okuyucuya söylenir.
            <View
              accessible
              accessibilityLabel={`${pctText} ${trendLabel}`}
              style={[styles.chip, { backgroundColor: trendBg }]}
            >
              <Icon name={up ? 'trending-up' : 'trending-down'} size={15} color={trendColor} />
              <Text style={[styles.chipText, { color: trendColor }]} numberOfLines={1}>
                {pctText}
              </Text>
            </View>
          ) : (
            <View />
          )}
          {accessory}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Büyük yazıda etiket ve dönem birbirini "…" ile kesmesin: sığmazsa dönem alt satıra iner.
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.md,
    rowGap: 4,
  },
  label: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    flexShrink: 1,
  },
  amount: {
    marginTop: 10,
  },
  skeleton: { height: 56, width: '62%', borderRadius: 14 },
  failed: { minHeight: 56, justifyContent: 'center', gap: 2 },
  dash: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 34, lineHeight: 38 },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 14,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    flexShrink: 1,
  },
  chipText: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 16,
    flexShrink: 1,
  },
});
