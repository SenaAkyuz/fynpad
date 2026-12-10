import { useTranslation } from 'react-i18next';
import { type StyleProp, type ViewStyle } from 'react-native';

import { HeroStatTile } from '@/components/analytics/HeroStatTile';
import { AmountText } from '@/components/ui/AmountText';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type AvgDailySpendCardProps = {
  value: number;
  currency: Currency;
  locale: Locale;
  /** dönem bilgisi (örn. "bu ay"); geriye dönük uyumluluk için tutulur, kısa karoda gösterilmez */
  periodLabel: string;
  style?: StyleProp<ViewStyle>;
};

/** Hero istatistik karosu: dönemin günlük ortalama harcaması (kısa etiket, ondalıksız). */
export function AvgDailySpendCard({ value, currency, locale, style }: AvgDailySpendCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <HeroStatTile label={t('analytics.avgDailyShort', { defaultValue: 'Günlük ort.' })} style={style}>
      <AmountText
        amount={value}
        currency={currency}
        locale={locale}
        size={17}
        color={colors.onHero}
        dimColor={colors.onHeroVariant}
        hideDecimals
        shrinkToFit
      />
    </HeroStatTile>
  );
}
