import { useTranslation } from 'react-i18next';

import { PreferencePicker } from '@/components/settings/PreferencePicker';
import { COMMON_CURRENCIES, SUPPORTED_CURRENCIES } from '@/lib/currencies';
import type { Currency } from '@/types';

/**
 * Hap listesi: yaygın üç para birimi (TRY, USD, EUR) + seçili "diğer" para birimi. Kalan
 * 27 para birimi "Diğer" hapından açılan listede durur: formlar kalabalıklaşmaz.
 */
export function currencyChoices(selected: Currency | null | undefined): Currency[] {
  const common: Currency[] = [...COMMON_CURRENCIES];
  return selected && !common.includes(selected) ? [...common, selected] : common;
}

/** Para biriminin görünen adı ("GBP, İngiliz sterlini"). */
export function useCurrencyLabel() {
  const { t } = useTranslation();
  return (c: Currency) => `${c}, ${t(`currencies.${c}`)}`;
}

export function OtherCurrencyPicker({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: Currency | null | undefined;
  onSelect: (c: Currency) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const label = useCurrencyLabel();
  const common = COMMON_CURRENCIES as readonly string[];
  return (
    <PreferencePicker
      visible={visible}
      title={t('currencies.pickTitle')}
      options={SUPPORTED_CURRENCIES.filter((c) => !common.includes(c)).map((c) => ({
        value: c,
        label: label(c),
      }))}
      selectedValue={value ?? 'TRY'}
      onSelect={onSelect}
      onClose={onClose}
    />
  );
}
