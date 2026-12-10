import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PreferencePicker } from '@/components/settings/PreferencePicker';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { INSTALLMENT_COUNTS } from '@/lib/installments';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Hızlı ekleme: kredi kartı gideri için taksit sayısı (1 = tek çekim). AccountRow ile aynı
 * gruplu satır ölçüleri; seçim ayarlar seçicisiyle aynı alt sheet'te.
 */
export function InstallmentCountRow({
  value,
  onChange,
}: {
  value: number;
  onChange: (count: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const label = (n: number) =>
    n <= 1 ? t('installments.single') : t('installments.countOption', { count: n });
  const title = t('installments.pickerTitle');

  return (
    <View style={styles.row}>
      <MotionPressable scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${label(value)}`}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        onPress={() => setOpen(true)}
      >
        <Icon name="calendar-range" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="labelMd" style={styles.label} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1}>
          {label(value)}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </MotionPressable>
      <PreferencePicker
        visible={open}
        title={title}
        options={[1, ...INSTALLMENT_COUNTS].map((n) => ({ value: String(n), label: label(n) }))}
        selectedValue={String(value)}
        onSelect={(v) => onChange(Number(v))}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: spacing.lg },
  press: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  pressed: { opacity: 0.6 },
  label: { flex: 1, fontSize: 15 },
});
