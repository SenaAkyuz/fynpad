import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Text } from '@/components/ui/Text';
import { darkColors, radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type NetSavingsCardProps = {
  value: number;
  currency: Currency;
  locale: Locale;
  /** birikim oranı (net/gelir, 0..1); pozitif birikimde ilerleme çubuğu için */
  savingsRate?: number | null;
  style?: StyleProp<ViewStyle>;
};

/**
 * Net birikim kutucuğu: koyu (mürekkep) kart, her iki temada koyu. Pozitif değer lime,
 * negatif kırmızı; birikim oranı varsa ince lime ilerleme çubuğu + oran metni.
 */
export function NetSavingsCard({ value, currency, locale, savingsRate, style }: NetSavingsCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const positive = value >= 0;
  const barPct = savingsRate != null ? Math.min(Math.max(savingsRate * 100, 0), 100) : null;
  const valueColor = positive ? colors.accent : darkColors.tertiary;

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }, style]}>
      <Text style={[styles.label, { color: colors.onHeroVariant }]} numberOfLines={1}>
        {t('analytics.netSavings')}
      </Text>
      <AmountText
        amount={value}
        currency={currency}
        locale={locale}
        size={22}
        shrinkToFit
        signed={value !== 0}
        color={valueColor}
        dimColor={valueColor}
      />
      {barPct != null ? (
        <>
          <View style={[styles.track, { backgroundColor: colors.heroContainer }]}>
            <View style={[styles.fill, { width: `${barPct}%`, backgroundColor: colors.accent }]} />
          </View>
          <Text style={[styles.caption, { color: colors.onHeroVariant }]} numberOfLines={1}>
            {t('analytics.savingsRateCaption', {
              percent: Math.round(barPct),
              defaultValue: 'Birikim oranı %{{percent}}',
            })}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 20,
    gap: 8,
  },
  label: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 17,
  },
  track: {
    height: 4,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  caption: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 12,
    lineHeight: 16,
  },
});
