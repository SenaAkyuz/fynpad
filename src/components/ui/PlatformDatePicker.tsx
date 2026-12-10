import { useTranslation } from 'react-i18next';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { CalendarGrid } from '@/components/ui/CalendarGrid';

export type PlatformDatePickerProps = {
  visible: boolean;
  /** Seçili tarih (YYYY-MM-DD). */
  value: string;
  minimumDate?: string;
  maximumDate?: string;
  /** Kullanıcı bir tarih seçtiğinde (YYYY-MM-DD). */
  onChange: (iso: string) => void;
  /** Seçici kapandığında (seçim ya da iptal). */
  onClose: () => void;
  /** Sheet başlığı (varsayılan: "Tarih"). */
  title?: string;
};

/**
 * Alttan açılan tarih seçici (iOS + Android aynı): ortak BottomSheet içinde uygulamanın kendi takvimi.
 * Güne dokunmak seçer ve kapatır; kapat, sürükleme ya da arka plan iptal eder. Sistem takvim
 * diyaloğu (Android'de yeşil) kullanılmaz.
 */
export function PlatformDatePicker({
  visible,
  value,
  minimumDate,
  maximumDate,
  onChange,
  onClose,
  title,
}: PlatformDatePickerProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet visible={visible} title={title ?? t('quickAdd.date')} onClose={onClose}>
      {visible ? (
        <CalendarGrid
          value={value}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onSelect={(iso) => {
            onChange(iso);
            onClose();
          }}
        />
      ) : null}
    </BottomSheet>
  );
}
