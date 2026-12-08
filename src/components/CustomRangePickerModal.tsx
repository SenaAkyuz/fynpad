import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { DateRow } from '@/components/quick-add/DateRow';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { useAppStore } from '@/stores/useAppStore';
import { SCRIM, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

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
  const { colors } = useTheme();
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
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surfaceContainerLowest }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.grabber, { backgroundColor: colors.surfaceContainerHighest }]} />
          <View style={styles.header}>
            <Text variant="headlineMd" accessibilityRole="header" style={styles.title}>
              {t('period.customRange.title')}
            </Text>
            <IconButton icon="x" accessibilityLabel={t('common.close')} onPress={onClose} />
          </View>

          <View style={styles.rows}>
            <DateRow
              value={start}
              onChange={setStart}
              locale={locale}
              label={t('period.customRange.from')}
            />
            <DateRow
              value={end}
              onChange={setEnd}
              locale={locale}
              label={t('period.customRange.to')}
              minimumDate={start}
            />
          </View>

          <View style={styles.actions}>
            <Button label={t('common.cancel')} variant="secondary" onPress={onClose} style={styles.flex} />
            <Button label={t('common.apply')} onPress={() => onConfirm(start, end)} style={styles.flex} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: SCRIM,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.stackLg,
    gap: spacing.lg,
  },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  title: { flex: 1 },
  rows: {
    gap: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex: { flex: 1 },
});
