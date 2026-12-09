import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { DateRow } from '@/components/quick-add/DateRow';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/stores/useAppStore';
import { spacing } from '@/theme/tokens';

export type CustomRangePickerModalProps = {
  visible: boolean;
  /** 'YYYY-MM-DD' — modal açıldığında başlangıç değeri */
  initialStart: string;
  /** 'YYYY-MM-DD' */
  initialEnd: string;
  onClose: () => void;
  onConfirm: (start: string, end: string) => void;
};

/**
 * Özel tarih aralığı seçici (bottom sheet). Mevcut DateRow + native DateTimePicker'ı
 * yeniden kullanır; başlangıç + bitiş tarihi. Onayda start>end ise üst katman
 * (makeCustomPeriod) takas eder.
 */
export function CustomRangePickerModal({
  visible,
  initialStart,
  initialEnd,
  onClose,
  onConfirm,
}: CustomRangePickerModalProps) {
  const { t } = useTranslation();
  const locale = useAppStore((s) => s.locale);

  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);

  // Modal her açılışta mevcut filtreyle senkron başlasın.
  useEffect(() => {
    if (visible) {
      setStart(initialStart);
      setEnd(initialEnd);
    }
  }, [visible, initialStart, initialEnd]);

  return (
    <BottomSheet
      visible={visible}
      title={t('period.customRange.title')}
      onClose={onClose}
      footer={
        <View style={styles.actions}>
          <Button label={t('common.cancel')} variant="secondary" onPress={onClose} style={styles.flex} />
          <Button label={t('common.apply')} onPress={() => onConfirm(start, end)} style={styles.flex} />
        </View>
      }
    >
      <View style={styles.rows}>
        <DateRow value={start} onChange={setStart} locale={locale} label={t('period.customRange.from')} />
        <DateRow
          value={end}
          onChange={setEnd}
          locale={locale}
          label={t('period.customRange.to')}
          minimumDate={start}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rows: {
    gap: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex: { flex: 1 },
});
