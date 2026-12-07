import { useTranslation } from 'react-i18next';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { CategoryKind } from '@/types';

export type KindToggleProps = {
  value: CategoryKind;
  onChange: (kind: CategoryKind) => void;
};

/**
 * Gider / Gelir seçici: ortak SegmentedControl (gri ray + mürekkep hap, kayan geçiş, haptik).
 * Sıra tasarımdaki gibi önce Gider (en sık kullanılan).
 */
export function KindToggle({ value, onChange }: KindToggleProps) {
  const { t } = useTranslation();

  return (
    <SegmentedControl
      options={[
        { value: 'expense', label: t('quickAdd.kindExpense') },
        { value: 'income', label: t('quickAdd.kindIncome') },
      ]}
      value={value}
      onChange={(next) => onChange(next as CategoryKind)}
      tone="ink"
    />
  );
}
