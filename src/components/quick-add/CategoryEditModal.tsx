import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from '@/hooks/useCategories';
import { categoryEditSchema } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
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
  'more-horizontal',
];

/** Hazır renk swatch'leri (design paleti + birkaç nötr ton). */
export const COLOR_SWATCHES: string[] = [
  '#6b38d4',
  '#006c49',
  '#b90538',
  '#7c2d12',
  '#1d4ed8',
  '#dc2626',
  '#0d8569',
  '#d97706',
  '#0891b2',
  '#494454',
];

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
 * Kategori oluşturma/düzenleme alt sheet'i (tutamak, solda başlık, yuvarlak kapat):
 * isim + ikon ızgarası (seçili ikon seçilen renkte önizlenir) + renk swatch + yapışkan kaydet (+ sil).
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
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const isOnline = useNetworkStore((s) => s.isOnline);

  const isEdit = !!category;
  const effectiveKind = category?.kind ?? kind;

  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState<IconName>((category?.icon as IconName) ?? CATEGORY_ICON_OPTIONS[0]);
  const [color, setColor] = useState<string>(category?.color ?? COLOR_SWATCHES[0]);
  const [error, setError] = useState('');

  const reset = () => {
    setName('');
    setIcon(CATEGORY_ICON_OPTIONS[0]);
    setColor(COLOR_SWATCHES[0]);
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
      t('categoryEdit.deleteConfirmMessage', { name: t(category.name) }),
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
                size={36}
                accessibilityLabel={t('common.close')}
                onPress={close}
                style={{ backgroundColor: colors.surfaceContainer, borderWidth: 0 }}
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              <TextInput
                label={t('categoryEdit.nameLabel')}
                placeholder={t('categoryEdit.namePlaceholder')}
                value={name}
                onChangeText={setName}
                maxLength={40}
                autoFocus={!isEdit}
              />

              <View style={styles.section}>
                <Text variant="labelMd">{t('categoryEdit.iconLabel')}</Text>
                <View style={styles.iconGrid}>
                  {CATEGORY_ICON_OPTIONS.map((name) => {
                    const active = name === icon;
                    return (
                      <Pressable
                        key={name}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setIcon(name)}
                        style={({ pressed }) => [
                          styles.iconTile,
                          { backgroundColor: active ? color : colors.surfaceContainer },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Icon
                          name={name}
                          size={20}
                          color={active ? '#FFFFFF' : colors.onSurface}
                          strokeWidth={1.9}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.section}>
                <Text variant="labelMd">{t('categoryEdit.colorLabel')}</Text>
                <View style={styles.colorRow}>
                  {COLOR_SWATCHES.map((swatch) => {
                    const active = swatch === color;
                    return (
                      <Pressable
                        key={swatch}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setColor(swatch)}
                        style={[styles.swatchRing, { borderColor: active ? colors.onSurface : 'transparent' }]}
                      >
                        <View style={[styles.swatch, { backgroundColor: swatch }]}>
                          {active ? <Icon name="check" size={16} color="#FFFFFF" strokeWidth={2.5} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.footer, { borderTopColor: colors.outlineVariant }]}>
              <ErrorText style={styles.error}>{error}</ErrorText>
              <Button label={t('categoryEdit.save')} loading={saving} onPress={onSave} />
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
    backgroundColor: 'rgba(0,0,0,0.45)',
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xl - 4,
    paddingBottom: spacing.lg,
  },
  title: {
    flex: 1,
    paddingTop: 4,
  },
  body: {
    paddingHorizontal: spacing.xl - 4,
    paddingBottom: spacing.lg,
    gap: spacing.xl,
  },
  section: {
    gap: spacing.md,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  iconTile: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  swatchRing: {
    width: 44,
    height: 44,
    borderRadius: radii.full,
    borderWidth: 2,
    padding: 3,
  },
  swatch: {
    flex: 1,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: spacing.xl - 4,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  error: {
    textAlign: 'center',
  },
});
