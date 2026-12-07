import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { type ToneName } from '@/theme/tones';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

export type CurrencyRowProps = {
  value: Currency;
  onChange: (currency: Currency) => void;
  /**
   * true → beyaz bir grubun (ListGroup) içindeki satır: kendi zemini/köşesi yok.
   * false (varsayılan) → tek başına duran dolgulu satır.
   */
  grouped?: boolean;
  /** Verilirse ikon, bu tonda küçük kare karo (34) içinde çizilir (canlı grup satırları). */
  tone?: ToneName;
};

const CURRENCIES: Currency[] = ['TRY', 'USD', 'EUR'];

/** Para birimi satırı: ikon + etiket + 3 hap (TRY/USD/EUR). Dar ekranda haplar alt satıra iner. */
export function CurrencyRow({ value, onChange, grouped = false, tone }: CurrencyRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={[styles.row, !grouped && [styles.standalone, { backgroundColor: colors.surfaceContainer }]]}>
      <View style={styles.left}>
        {tone ? (
          <CategoryIcon icon="wallet" tone={tone} size={34} shape="square" />
        ) : (
          <Icon name="dollar-sign" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        )}
        <Text variant="labelMd" style={styles.label} numberOfLines={1}>
          {t('quickAdd.currency')}
        </Text>
      </View>
      <View style={styles.chips}>
        {CURRENCIES.map((currency) => (
          <Chip
            tone="filled"
            key={currency}
            label={currency}
            selected={currency === value}
            onPress={() => onChange(currency)}
            style={styles.chip}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
    columnGap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 60,
  },
  standalone: {
    borderRadius: 18,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexGrow: 1,
  },
  label: {
    fontSize: 15,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.full,
  },
});
