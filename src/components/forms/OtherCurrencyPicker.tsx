import { useTranslation } from 'react-i18next';

import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { suggestedCurrencies } from '@/lib/currencies';
import type { Currency } from '@/types';

/**
 * Form hapları: ana para birimi + yaygınlar (TRY/USD/EUR) + seçili değer. Tüm 30 para birimi
 * "Tümü" hapından açılan ortak aranabilir seçicide (CurrencyPicker).
 */
export function currencyChoices(
  selected: Currency | null | undefined,
  main?: Currency | null
): Currency[] {
  return suggestedCurrencies(main ?? null, selected ?? null);
}

/** Para biriminin görünen adı ("GBP, İngiliz sterlini"). */
export function useCurrencyLabel() {
  const { t } = useTranslation();
  return (c: Currency) => `${c}, ${t(`currencies.${c}`)}`;
}

/** Geriye uyumlu ad: ortak aranabilir seçici. */
export function OtherCurrencyPicker(props: {
  visible: boolean;
  value: Currency | null | undefined;
  onSelect: (c: Currency) => void;
  onClose: () => void;
}) {
  return <CurrencyPicker {...props} />;
}
