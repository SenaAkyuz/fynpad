import { useTranslation } from 'react-i18next';

import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import type { ViewCurrency } from '@/stores/useAppStore';
import type { Currency } from '@/types';

export type CurrencyScopeSelectorProps = {
  /** Kayıtlarda gerçekten bulunan para birimleri (bkz. lib/currencyScope → distinctCurrencies). */
  currencies: Currency[];
  value: ViewCurrency;
  onChange: (view: ViewCurrency) => void;
  /** "Tümü" kilitliyse (Premium değil) dokunuş bunu çağırır. */
  allLocked?: boolean;
  onLockedAll?: () => void;
  /** Sonda "Tümü" seçeneği (varsayılan açık). */
  showAll?: boolean;
};

/**
 * Açık zemin için para birimi görünüm seçicisi (HeroCurrencyPills'in eşi). Yalnızca birden fazla
 * para birimi varken görünür; her para birimi ayrı, sonda "Tümü" (Premium, dönüştürülmüş).
 */
export function CurrencyScopeSelector({
  currencies,
  value,
  onChange,
  allLocked = false,
  onLockedAll,
  showAll = true,
}: CurrencyScopeSelectorProps) {
  const { t } = useTranslation();
  if (currencies.length < 2) {
    return null;
  }

  const options: SegmentOption[] = [
    ...currencies.map((c) => ({ value: c, label: c })),
    ...(showAll
      ? [{ value: 'ALL', label: allLocked ? `${t('currencies.all')} · Premium` : t('currencies.all') }]
      : []),
  ];

  return (
    <SegmentedControl
      tone="filter"
      options={options}
      value={value}
      onChange={(v) => {
        if (v === 'ALL' && allLocked) {
          onLockedAll?.();
          return;
        }
        onChange(v as ViewCurrency);
      }}
    />
  );
}
