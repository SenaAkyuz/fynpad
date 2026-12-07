import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatAbsoluteDate, fromISODate, toISODate } from '@/lib/format';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';

export type DateRowProps = {
  /** 'YYYY-MM-DD' */
  value: string;
  onChange: (iso: string) => void;
  locale: Locale;
  /** opsiyonel etiket override (default: quickAdd.date). Recurring config'de "Başlangıç"/"Bitiş". */
  label?: string;
  /** 'YYYY-MM-DD' — seçilebilir minimum tarih (örn. bitiş ≥ başlangıç). */
  minimumDate?: string;
  /**
   * true → beyaz bir grubun (ListGroup) içindeki satır: kendi zemini/köşesi yok.
   * false (varsayılan) → tek başına duran dolgulu satır.
   */
  grouped?: boolean;
};

/**
 * Tarih satırı: takvim ikonu + etiket, sağda soluk tarih + ›. Tap → native date picker.
 * Geçmiş ve gelecek tarih kabul edilir (brief 4.2).
 */
export function DateRow({ value, onChange, locale, label, minimumDate, grouped = false }: DateRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [show, setShow] = useState(false);

  const onPick = (event: DateTimePickerEvent, selected?: Date) => {
    // Android: dialog kapanır; iOS: inline spinner.
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (event.type === 'set' && selected) {
      onChange(toISODate(selected));
    }
  };

  const title = label ?? t('quickAdd.date');

  return (
    <View style={[styles.row, !grouped && [styles.standalone, { backgroundColor: colors.surfaceContainer }]]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${formatAbsoluteDate(value, locale)}`}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        onPress={() => setShow((s) => !s)}
      >
        <Icon name="calendar" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="labelMd" style={styles.label} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1}>
          {formatAbsoluteDate(value, locale)}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </Pressable>

      {show ? (
        <DateTimePicker
          value={fromISODate(value)}
          mode="date"
          display={Platform.OS === 'ios' ? 'compact' : 'default'}
          minimumDate={minimumDate ? fromISODate(minimumDate) : undefined}
          onChange={onPick}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  standalone: {
    borderRadius: 18,
  },
  press: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    flex: 1,
    fontSize: 15,
  },
});
