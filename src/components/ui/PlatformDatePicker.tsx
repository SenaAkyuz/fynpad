import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { fromISODate, toISODate } from '@/lib/format';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type PlatformDatePickerProps = {
  visible: boolean;
  /** Seçili tarih (YYYY-MM-DD). */
  value: string;
  minimumDate?: string;
  maximumDate?: string;
  /** Kullanıcı bir tarih ONAYLADIĞINDA (YYYY-MM-DD). */
  onChange: (iso: string) => void;
  /** Seçici kapandığında (onaylı ya da iptal). */
  onClose: () => void;
  /** iOS sheet başlığı (varsayılan: "Tarih"). Android sistem diyaloğu başlık göstermez. */
  title?: string;
};

/**
 * Platformlar arası tarih seçici — iki platformda da aynı akış: dokun → takvim açılır → seç → kapanır.
 * - Android: sistemin takvim diyaloğu (onay = seçim, iptal = kapanış).
 * - iOS: ortak BottomSheet içinde satır içi takvim + "Vazgeç / Uygula"; arka plana dokunmak iptal eder.
 *   (Eski `compact` görünüm satırın yanına küçük bir düğme ekliyor, ikinci dokunuş istiyordu.)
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
  const { colors, resolved } = useTheme();
  const [draft, setDraft] = useState(() => fromISODate(value));

  // Her açılışta güncel değerden başla.
  useEffect(() => {
    if (visible) setDraft(fromISODate(value));
  }, [visible, value]);

  const min = minimumDate ? fromISODate(minimumDate) : undefined;
  const max = maximumDate ? fromISODate(maximumDate) : undefined;

  if (Platform.OS !== 'ios') {
    if (!visible) return null;
    return (
      <DateTimePicker
        value={fromISODate(value)}
        mode="date"
        display="default"
        minimumDate={min}
        maximumDate={max}
        onChange={(event: DateTimePickerEvent, selected?: Date) => {
          onClose();
          if (event.type === 'set' && selected) onChange(toISODate(selected));
        }}
      />
    );
  }

  const confirm = () => {
    onChange(toISODate(draft));
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      title={title ?? t('quickAdd.date')}
      onClose={onClose}
      footer={
        <View style={styles.actions}>
          <Button label={t('common.cancel')} variant="secondary" onPress={onClose} style={styles.flex} />
          <Button label={t('common.apply')} onPress={confirm} style={styles.flex} />
        </View>
      }
    >
      <DateTimePicker
        value={draft}
        mode="date"
        display="inline"
        themeVariant={resolved === 'dark' ? 'dark' : 'light'}
        accentColor={colors.onSurface}
        minimumDate={min}
        maximumDate={max}
        onChange={(_event: DateTimePickerEvent, selected?: Date) => {
          if (selected) setDraft(selected);
        }}
        style={styles.picker}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  picker: { alignSelf: 'center' },
  actions: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
