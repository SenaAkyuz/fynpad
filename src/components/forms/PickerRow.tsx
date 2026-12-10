import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PreferencePicker, type PreferenceOption } from '@/components/settings/PreferencePicker';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type PickerRowProps<T extends string> = {
  icon: IconName;
  label: string;
  options: PreferenceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Seçili değer yoksa gösterilecek metin. */
  placeholder?: string;
};

/** Gruplu form satırı (AccountRow ile aynı ölçüler): ikon + etiket + seçili değer + ›, alt sheet seçici. */
export function PickerRow<T extends string>({
  icon,
  label,
  options,
  value,
  onChange,
  placeholder,
}: PickerRowProps<T>) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const shown = selected?.label ?? placeholder ?? '';

  return (
    <View style={styles.row}>
      <MotionPressable scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        onPress={() => setOpen(true)}
      >
        <Icon name={icon} size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="labelMd" style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text
          variant="bodyMd"
          color={selected ? 'onSurfaceVariant' : 'outline'}
          numberOfLines={1}
          style={styles.value}
        >
          {shown}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </MotionPressable>
      <PreferencePicker
        visible={open}
        title={label}
        options={options}
        selectedValue={value}
        onSelect={onChange}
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
  value: { maxWidth: '55%' },
});
