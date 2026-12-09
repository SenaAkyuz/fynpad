import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { Chip } from '@/components/ui/Chip';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { spacing } from '@/theme/tokens';
import type { Currency } from '@/types';

export type CurrencyChoicesProps = {
  value: Currency;
  onChange: (currency: Currency) => void;
  /**
   * true → para birimi değiştirilemez (ör. hareketi olan hesap): diğer haplar devre dışı,
   * "Diğer" gizli.
   */
  locked?: boolean;
  /** Grup etiketi (ekran okuyucu). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Formların ortak para birimi hap satırı: ana para birimi + yaygınlar + seçili değer (lime seçim
 * hapları), sonda "Diğer" → aranabilir CurrencyPicker. Dar ekranda alt satıra sarar.
 */
export function CurrencyChoices({ value, onChange, locked = false, accessibilityLabel, style }: CurrencyChoicesProps) {
  const { t } = useTranslation();
  const mainCurrency = useMainCurrency();
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <View style={[styles.row, style]} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {currencyChoices(value, mainCurrency).map((c) => (
        <Chip
          key={c}
          tone="filled"
          role="radio"
          label={c}
          selected={value === c}
          disabled={locked && value !== c}
          onPress={() => onChange(c)}
        />
      ))}
      {!locked ? (
        <Chip tone="filled" label={t('currencies.other')} onPress={() => setPickerOpen(true)} />
      ) : null}
      <CurrencyPicker
        visible={pickerOpen}
        value={value}
        onSelect={onChange}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
