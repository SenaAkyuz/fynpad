import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type AvgDailySpendCardProps = {
  value: number;
  currency: Currency;
  locale: Locale;
  /** dönem bilgisi alt etiketi (örn. "bu ay") */
  periodLabel: string;
  style?: StyleProp<ViewStyle>;
};

/** Ortalama günlük harcama kutucuğu: beyaz kart, değer + dönem etiketi. */
export function AvgDailySpendCard({ value, currency, locale, periodLabel, style }: AvgDailySpendCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }, style]}>
      <Text style={[styles.label, { color: colors.onSurfaceVariant }]} numberOfLines={2}>
        {t('analytics.avgDailySpend')}
      </Text>
      <AmountText amount={value} currency={currency} locale={locale} size={22} shrinkToFit />
      <View style={styles.sub}>
        <Icon name="trending-down" size={14} color={colors.secondary} />
        <Text style={[styles.caption, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
          {periodLabel}
        </Text>
      </View>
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
  sub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  caption: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
});
