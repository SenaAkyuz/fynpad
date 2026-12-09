import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type PreferenceOption<T extends string> = {
  value: T;
  label: string;
  helperText?: string;
};

export type PreferencePickerProps<T extends string> = {
  visible: boolean;
  title: string;
  options: PreferenceOption<T>[];
  selectedValue: T;
  onSelect: (value: T) => void;
  onClose: () => void;
  /** Başlık altında isteğe bağlı açıklama metni (PickerSheet.dc.html). */
  description?: string;
};

/**
 * Alt-sheet seçici (Language / Currency / Theme ortak; Design B PickerSheet). Ortak BottomSheet:
 * solda başlık, sağda yuvarlak kapat; seçenekler gri grup içinde ince çizgiyle ayrılmış satırlar, seçili olanda
 * sağda onay işareti. Option tap → onSelect + kapanış. Backdrop tap kapatır.
 */
export function PreferencePicker<T extends string>({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  description,
}: PreferencePickerProps<T>) {
  const { colors } = useTheme();
  // Seçili satır: nötr zemin; seçimi lime onay işareti taşır (pastel lime tint kaldırıldı).
  const selectedBg = colors.surfaceContainer;

  return (
    <BottomSheet visible={visible} title={title} subtitle={description} onClose={onClose}>
      <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={styles.scroll}>
        <View style={[styles.group, { backgroundColor: colors.background }]}>
          {options.map((opt, i) => {
            const active = opt.value === selectedValue;
            return (
              <View key={opt.value}>
                {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    onSelect(opt.value);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    active && { backgroundColor: selectedBg },
                    pressed && { backgroundColor: colors.surfaceContainer },
                  ]}
                >
                  <View style={styles.optionText}>
                    <Text variant="bodyLg" style={active ? styles.labelActive : styles.label}>
                      {opt.label}
                    </Text>
                    {opt.helperText ? (
                      <Text variant="labelSm" color="onSurfaceVariant">
                        {opt.helperText}
                      </Text>
                    ) : null}
                  </View>
                  {active ? (
                    <View style={[styles.check, { backgroundColor: colors.accent }]}>
                      <Icon name="check" size={14} color={colors.onAccent} strokeWidth={3} />
                    </View>
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  group: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing.lg,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 22,
  },
  labelActive: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
});
