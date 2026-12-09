import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { SCRIM, spacing } from '@/theme/tokens';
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
 * Alt-sheet seçici (Language / Currency / Theme ortak; Design B PickerSheet). Tutamak, solda başlık,
 * sağda yuvarlak kapat; seçenekler gri grup içinde ince çizgiyle ayrılmış satırlar, seçili olanda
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
  const { t } = useTranslation();
  const { colors } = useTheme();
  // Seçili satır: yumuşak lime zemin + lime onay rozeti (iki temada da okunur).
  // Seçili satır: nötr zemin; seçimi lime onay işareti taşır (pastel lime tint kaldırıldı).
  const selectedBg = colors.surfaceContainer;
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
        />
        <Animated.View
          entering={reduceMotion ? undefined : SlideInDown.duration(240)}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceContainerLowest,
              paddingBottom: insets.bottom + spacing.xl,
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: colors.surfaceContainerHighest }]} />

          <View style={styles.header}>
            <Text variant="headlineMd" accessibilityRole="header" style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={4}
              onPress={onClose}
              style={({ pressed }) => [
                styles.close,
                { backgroundColor: colors.surfaceContainer },
                pressed && styles.pressed,
              ]}
            >
              <Icon name="x" size={20} color={colors.onSurface} strokeWidth={1.9} />
            </Pressable>
          </View>

          {description ? (
            <Text variant="labelMd" color="onSurfaceVariant" style={styles.description}>
              {description}
            </Text>
          ) : null}

          <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={styles.scroll}>
            <View style={[styles.group, { backgroundColor: colors.background }]}>
              {options.map((opt, i) => {
                const active = opt.value === selectedValue;
                return (
                  <View key={opt.value}>
                    {i > 0 ? (
                      <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
                    ) : null}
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
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: SCRIM,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    maxHeight: '88%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    gap: 14,
  },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  title: { flex: 1 },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  description: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    paddingHorizontal: spacing.xs,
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
