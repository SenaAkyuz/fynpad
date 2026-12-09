import { useTranslation } from 'react-i18next';

import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import type { CategoryKind } from '@/types';

export type KindToggleProps = {
  value: CategoryKind;
  onChange: (kind: CategoryKind) => void;
  /**
   * Verilirse üçüncü segment olarak "Transfer" görünür. Seçim değeri değiştirmez; yalnızca bu
   * geri çağrıyı çalıştırır (transfer ayrı ekranda girilir, gelir/gider değildir).
   */
  onTransferPress?: () => void;
};

/**
 * Gider / Gelir seçici (form seçimi): ortak SegmentedControl, beyaz sheet üstünde #EDEEF0 ray,
 * seçili segment lime hap. Sıra tasarımdaki gibi önce Gider (en sık kullanılan).
 */
export function KindToggle({ value, onChange, onTransferPress }: KindToggleProps) {
  const { t } = useTranslation();

  const options: SegmentOption[] = [
    { value: 'expense', label: t('quickAdd.kindExpense') },
    { value: 'income', label: t('quickAdd.kindIncome') },
  ];
  if (onTransferPress) {
    options.push({ value: 'transfer', label: t('transfer.title') });
  }

  return (
    <SegmentedControl
      surface="sheet"
      options={options}
      value={value}
      onChange={(next) => (next === 'transfer' ? onTransferPress?.() : onChange(next as CategoryKind))}
    />
  );
}
