import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from '@/hooks/useCategories';
import { categoryLabel } from '@/lib/categories';
import { categoryEditSchema } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { CATEGORY_HUES, CATEGORY_HUE_SWATCHES, TONE_SWATCHES, hueNameForColor } from '@/theme/tones';
import { SCRIM, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, CategoryKind } from '@/types';

/** Custom kategori için seçilebilir ikonlar (Icon kütüphanesinden hazır olanlar). */
export const CATEGORY_ICON_OPTIONS: IconName[] = [
  'shopping-bag',
  'shopping-cart',
  'coffee',
  'home',
  'navigation',
  'truck',
  'briefcase',
  'dollar-sign',
  'credit-card',
  'gift',
  'heart',
  'film',
  'music',
  'book',
  'smartphone',
  'zap',
  'droplet',
  'tag',
  'activity',
  'award',
  'repeat',
  'edit-3',
  'utensils',
  'shopping-basket',
  'wallet',
  'piggy-bank',
  'trending-up',
  'plane',
  'car',
  'globe',
  'graduation-cap',
  'dumbbell',
  'gamepad',
  'tv',
  'newspaper',
  'file-text',
  'cloud',
  'sun',
  'key',
  'user',
  'shield',
  'star',
  'target',
  'more-horizontal',
];

/** Geriye dönük dışa aktarım (eski swatch listesi). Düzenleyici CATEGORY_HUE_SWATCHES sunar. */
export const COLOR_SWATCHES: string[] = TONE_SWATCHES.map((s) => s.color);

/**
 * Yeni özel kategorinin saklanan rengi (#5B5E66 → stone hue). Düzenlemede kayıtlı renk, kullanıcı
 * bir hue seçmedikçe OLDUĞU GİBİ korunur.
 */
const DEFAULT_COLOR = '#5B5E66';

export type CategoryEditModalProps = {
  visible: boolean;
  /** Yeni kategori bu kind'da oluşturulur (create mode). */
  kind: CategoryKind;
  /** Verilirse edit mode: alanlar bu kategoriden doldurulur, kaydet günceller, sil gösterilir. */
  category?: Category | null;
  onClose: () => void;
  /** Create mode sonrası yeni kategori. */
  onCreated?: (category: Category) => void;
  /** Edit mode sonrası güncellenen kategori. */
  onUpdated?: (category: Category) => void;
  /** Edit mode'da silindiğinde. */
  onDeleted?: () => void;
};

/**
 * Kategori oluşturma/düzenleme alt sheet'i (PickerSheet maketi dili: beyaz sheet, tutamak, 22pt
 * başlık, 40pt #EDEEF0 kapat): isim + nötr ikon ızgarası (seçili lime) + 7 hue renk seçici +
 * mürekkep kaydet (+ sil). Seçilen hue'nun hex'i mevcut `color` alanına yazılır; seçim yapılmazsa
 * kayıtlı renk değişmeden geri yazılır, yenide varsayılan stone.
 * Quick Add'den create, Categories ekranından create + edit olarak çağrılır.
 */
export function CategoryEditModal({
  visible,
  kind,
  category,
  onClose,
  onCreated,
  onUpdated,
  onDeleted,
}: CategoryEditModalProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  const insets = useSafeAreaInsets();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const isOnline = useNetworkStore((s) => s.isOnline);

  const isEdit = !!category;
  const effectiveKind = category?.kind ?? kind;

  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState<IconName>((category?.icon as IconName) ?? CATEGORY_ICON_OPTIONS[0]);
  // Kayıtlı renk, kullanıcı bir hue seçmedikçe aynen korunur; yeni kategoride varsayılan.
  const [color, setColor] = useState<string>(category?.color || DEFAULT_COLOR);
  const [error, setError] = useState('');

  const reset = () => {
    setName('');
    setIcon(CATEGORY_ICON_OPTIONS[0]);
    setColor(DEFAULT_COLOR);
    setError('');
  };

  const close = () => {
    if (!isEdit) {
      reset();
    }
    onClose();
  };

  const onSave = () => {
    setError('');
    const parsed = categoryEditSchema.safeParse({ name, icon, color, kind: effectiveKind });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      setError(first ? t(first.message) : t('errors.category.createFailed'));
      return;
    }

    if (isEdit && category) {
      // Çevrimdışı: 'online' networkMode ile mutation paused olur, onSuccess/onError tetiklenmez →
      // fire-and-forget ile kuyruğa düşür, modal'ı hemen kapat. (Optimistic yok: güncel ad sync sonrası görünür.)
      if (!isOnline) {
        updateCategory.mutate({ id: category.id, patch: { name: parsed.data.name, icon, color } });
        close();
        return;
      }
      updateCategory.mutate(
        { id: category.id, patch: { name: parsed.data.name, icon, color } },
        {
          onSuccess: (updated) => onUpdated?.(updated),
          onError: () => setError(t('errors.category.createFailed')),
        }
      );
      return;
    }

    if (!isOnline) {
      createCategory.mutate({ name: parsed.data.name, icon, color, kind: effectiveKind });
      close();
      return;
    }
    createCategory.mutate(
      { name: parsed.data.name, icon, color, kind: effectiveKind },
      {
        onSuccess: (created) => {
          reset();
          onCreated?.(created);
        },
        onError: () => setError(t('errors.category.createFailed')),
      }
    );
  };

  const onDelete = () => {
    if (!category) {
      return;
    }
    Alert.alert(
      t('categoryEdit.deleteConfirmTitle'),
      t('categoryEdit.deleteConfirmMessage', { name: categoryLabel(category, t) }),
      [
        { text: t('categoryEdit.deleteCancel'), style: 'cancel' },
        {
          text: t('categoryEdit.delete'),
          style: 'destructive',
          onPress: () => {
            if (!isOnline) {
              deleteCategory.mutate(category.id);
              onDeleted?.();
              return;
            }
            deleteCategory.mutate(category.id, {
              onSuccess: () => onDeleted?.(),
              onError: () => setError(t('errors.category.deleteFailed')),
            });
          },
        },
      ]
    );
  };

  const saving = createCategory.isPending || updateCategory.isPending;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel={t('common.close')}>
          <Pressable
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surfaceContainerLowest,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.grabber, { backgroundColor: colors.outlineVariant }]} />
            <View style={styles.header}>
              <Text variant="headlineMd" accessibilityRole="header" style={styles.title} numberOfLines={2}>
                {isEdit ? t('categoryEdit.editTitle') : t('categoryEdit.createTitle')}
              </Text>
              <IconButton
                icon="x"
                size={40}
                accessibilityLabel={t('common.close')}
                onPress={close}
                style={{ backgroundColor: colors.surfaceContainer }}
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              <View style={styles.nameRow}>
                {/* Canlı önizleme: seçili ikon, kategori ve işlem listelerindeki ortak karo gibi. */}
                <CategoryIcon
                  icon={icon}
                  color={color}
                  size={56}
                  style={styles.preview}
                />
                <View style={styles.flex}>
                  <TextInput
                    label={t('categoryEdit.nameLabel')}
                    placeholder={t('categoryEdit.namePlaceholder')}
                    value={name}
                    onChangeText={setName}
                    maxLength={40}
                    autoFocus={!isEdit}
                  />
                </View>
              </View>

              <View style={styles.section}>
                <Text variant="labelMd">{t('categoryEdit.iconLabel')}</Text>
                <View style={styles.iconGrid}>
                  {CATEGORY_ICON_OPTIONS.map((name) => {
                    const active = name === icon;
                    return (
                      <Pressable
                        key={name}
                        accessibilityRole="button"
                        accessibilityLabel={name}
                        accessibilityState={{ selected: active }}
                        onPress={() => setIcon(name)}
                        style={({ pressed }) => [
                          styles.iconCell,
                          { backgroundColor: active ? colors.accent : colors.surfaceContainer },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Icon
                          name={name}
                          size={22}
                          color={active ? colors.onAccent : colors.onSurface}
                          strokeWidth={1.9}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.section}>
                <Text variant="labelMd">{t('categoryEdit.colorLabel')}</Text>
                <View style={styles.swatchRow}>
                  {CATEGORY_HUE_SWATCHES.map((swatch, i) => {
                    const active = hueNameForColor(color) === swatch.name;
                    const hue = CATEGORY_HUES[swatch.name];
                    return (
                      <Pressable
                        key={swatch.name}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('categoryEdit.colorLabel')} ${i + 1}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => setColor(swatch.color)}
                        style={({ pressed }) => [
                          styles.swatchRing,
                          { borderColor: active ? colors.onSurface : 'transparent' },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={[styles.swatch, { backgroundColor: dark ? hue.dark : hue.light }]} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={styles.footer}>
              {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}
              <SubmitButton label={t('categoryEdit.save')} loading={saving} onPress={onSave} />
              {isEdit ? (
                <Button
                  label={t('categoryEdit.delete')}
                  variant="ghostDanger"
                  loading={deleteCategory.isPending}
                  onPress={onDelete}
                />
              ) : null}
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: SCRIM,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: 4,
    paddingHorizontal: 20,
    paddingBottom: spacing.md + 2,
  },
  title: {
    flex: 1,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.6,
  },
  body: {
    paddingHorizontal: 20,
    paddingBottom: spacing.lg,
    gap: 22,
  },
  section: {
    gap: spacing.md,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconCell: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  swatchRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  preview: {
    marginBottom: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: spacing.md,
    gap: 10,
  },
  error: {
    textAlign: 'center',
  },
});

/** Renkli karo üstünde okunur ikon rengi: açık zeminde mürekkep, koyu zeminde beyaz. */
export function tileIconColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#FFFFFF';
  const n = Number.parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma > 0.62 ? '#17181B' : '#FFFFFF';
}
