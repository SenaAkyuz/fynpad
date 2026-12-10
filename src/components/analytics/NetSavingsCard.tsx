import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { formatPercent } from '@/components/dashboard/CategoryBreakdown';
import { HeroStatTile, ON_INK_NEGATIVE } from '@/components/analytics/HeroStatTile';
import { Text } from '@/components/ui/Text';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type NetSavingsCardProps = {
  value: number;
  currency: Currency;
  locale: Locale;
  /** birikim oranı (net/gelir, 0..1); pozitif birikimde lime değer + ilerleme çubuğu */
  savingsRate?: number | null;
  style?: StyleProp<ViewStyle>;
};

/**
 * Hero istatistik karosu: birikim oranı. Oran varsa lime "%23" + altında lime çubuk (iz: mürekkep);
 * net negatifse "—" kırmızı (açık hero çipinde tutarıyla gösterilir).
 */
export function NetSavingsCard({ value, locale, savingsRate, style }: NetSavingsCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const pct = savingsRate != null ? Math.min(Math.max(savingsRate * 100, 0), 100) : null;
  const valueColor = pct != null ? colors.accent : value < 0 ? ON_INK_NEGATIVE : colors.onHeroVariant;

  return (
    <HeroStatTile
      label={t('analytics.savingsRateShort')}
      infoTitle={t('analytics.savingsRate')}
      info={t('analytics.savingsRateInfo')}
      style={style}
      footer={
        <View style={[styles.track, { backgroundColor: colors.hero }]}>
          {pct != null && pct > 0 ? (
            <View style={[styles.fill, { width: `${Math.max(pct, 4)}%`, backgroundColor: colors.accent }]} />
          ) : null}
        </View>
      }
    >
      <Text style={[styles.value, { color: valueColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {pct != null ? formatPercent(pct, locale) : '—'}
      </Text>
    </HeroStatTile>
  );
}

const styles = StyleSheet.create({
  value: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 20,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: radii.full,
    overflow: 'hidden',
    marginTop: 2,
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
});
