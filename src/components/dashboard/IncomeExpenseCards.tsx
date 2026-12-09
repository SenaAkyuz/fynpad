import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { darkColors } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type IncomeExpenseCardsProps = {
  income: number;
  expense: number;
  currency: Currency;
  locale: Locale;
  /** Toplam bilinmiyorsa (kur bekleniyor/alınamadı) tutar yerine yer tutucu. */
  unknown?: boolean;
  /** "Tümü" (ücretsiz): her kutucukta para birimi başına ayrı tutarlar. */
  lines?: { currency: Currency; income: number; expense: number }[];
};

/**
 * Hero içindeki yan yana iki koyu kutucuk: Gelir (↙ yeşil) / Gider (↗ kırmızı).
 * Hero her iki temada koyu → vurgu renkleri koyu paletten.
 */
export function IncomeExpenseCards({
  income,
  expense,
  currency,
  locale,
  unknown = false,
  lines,
}: IncomeExpenseCardsProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const tiles = [
    { key: 'income', label: t('dashboard.income'), amount: income, color: darkColors.secondary, rotate: '180deg' },
    { key: 'expense', label: t('dashboard.expense'), amount: expense, color: darkColors.tertiary, rotate: '0deg' },
  ];

  return (
    <View style={styles.row}>
      {tiles.map((c) => (
        <View
          key={c.key}
          style={[styles.tile, { backgroundColor: colors.heroContainer }]}
        >
          <View style={styles.head}>
            <View style={{ transform: [{ rotate: c.rotate }] }}>
              <Icon name="arrow-up-right" size={15} color={c.color} />
            </View>
            <Text style={[styles.label, { color: colors.onHeroVariant }]} numberOfLines={1}>
              {c.label}
            </Text>
          </View>
          {unknown ? (
            <Text style={[styles.unknown, { color: colors.onHeroVariant }]}>—</Text>
          ) : lines ? (
            lines.map((l) => (
              <AmountText
                key={l.currency}
                amount={c.key === 'income' ? l.income : l.expense}
                currency={l.currency}
                locale={locale}
                size={lines.length > 1 ? 16 : 19}
                color={colors.onHero}
                dimColor={colors.onHeroVariant}
                hideDecimals
                shrinkToFit
              />
            ))
          ) : (
          <AmountText
            amount={c.amount}
            currency={currency}
            locale={locale}
            size={19}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
            hideDecimals
            shrinkToFit
          />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  unknown: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 19, lineHeight: 26 },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    flex: 1,
    minWidth: 0,
    padding: 14,
    borderRadius: 18,
    gap: 6,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 17,
    flexShrink: 1,
  },
});
