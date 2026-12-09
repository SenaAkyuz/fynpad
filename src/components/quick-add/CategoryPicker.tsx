import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useDeleteCategory } from '@/hooks/useCategories';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { categoryLabel } from '@/lib/categories';
import type { Category, CategoryKind } from '@/types';

/** Seed'deki "Abonelikler" kategorisinin i18n-bağımsız sabit name key'i (bkz. 0002 migration). */
const SUBSCRIPTIONS_CATEGORY_NAME = 'dashboard.categories.subscriptions';

export type CategoryPickerProps = {
  categories: Category[];
  kind: CategoryKind;
  value: string;
  onChange: (categoryId: string) => void;
  onAddPress: () => void;
  /**
   * Verilirse "Abonelikler" kategorisi normal seçim yerine bu callback'i tetikler (Quick Add'de
   * subscription-edit modal'ını açmak için) ve sağ üstte ↗ rozeti gösterilir. Verilmezse abonelik
   * kategorisi diğerleri gibi normal seçilir (transaction-edit / recurring / filtre ekranları).
   */
  onSubscriptionPress?: () => void;
};

/**
 * Kategori grid (QuickAdd maketi): 4 sütun, 52pt nötr daire (#EDEEF0 + 22pt mürekkep ikon) + 12pt
 * etiket. Seçili kategori lime zemin + kalın mürekkep etiket. Son slot kesik çizgili "+" (yeni
 * kategori). Custom kategoriler
 * long-press ile silinebilir → işlemleri "Diğer"e taşınır. Default'lar silinemez.
 */
export function CategoryPicker({
  categories,
  kind,
  value,
  onChange,
  onAddPress,
  onSubscriptionPress,
}: CategoryPickerProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const deleteCategory = useDeleteCategory();

  const items = categories.filter((c) => c.kind === kind);

  const onLongPress = (category: Category) => {
    if (category.isDefault) {
      Alert.alert(t('categoryEdit.defaultCannotDelete'));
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
            deleteCategory.mutate(category.id, {
              onSuccess: () => {
                if (value === category.id) {
                  onChange('');
                }
              },
              onError: () => Alert.alert(t('errors.category.deleteFailed')),
            });
          },
        },
      ]
    );
  };

  return (
    <View style={styles.grid}>
      {items.map((category) => {
        // Abonelik kategorisi: callback verilmişse seçilmez, subscription-edit'i açan giriş noktasıdır.
        const isSubEntry = !!onSubscriptionPress && category.name === SUBSCRIPTIONS_CATEGORY_NAME;
        const active = !isSubEntry && category.id === value;
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
            onPress={() => (isSubEntry ? onSubscriptionPress!() : onChange(category.id))}
            onLongPress={() => onLongPress(category)}
          >
            <View style={styles.iconWrap}>
              <View
                style={[styles.tile, { backgroundColor: active ? colors.accent : colors.surfaceContainer }]}
              >
                <Icon
                  name={(category.icon || 'more-horizontal') as IconName}
                  size={22}
                  color={active ? colors.onAccent : colors.onSurface}
                  strokeWidth={1.9}
                />
              </View>
              {isSubEntry ? (
                <View style={[styles.entryBadge, { backgroundColor: colors.onSurface }]}>
                  <Icon name="arrow-up-right" size={12} color={colors.surfaceContainerLowest} strokeWidth={2.5} />
                </View>
              ) : null}
            </View>
            <Text
              variant="labelSm"
              color={active ? 'onSurface' : 'onSurfaceVariant'}
              numberOfLines={1}
              style={[styles.label, active && styles.labelActive]}
            >
              {categoryLabel(category, t)}
            </Text>
          </Pressable>
        );
      })}

      {/* + yeni kategori */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('quickAdd.addCategory')}
        style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
        onPress={onAddPress}
      >
        <View style={[styles.addBox, { borderColor: colors.outline }]}>
          <Icon name="plus" size={22} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        </View>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1} style={styles.label}>
          {t('quickAdd.addCategory')}
        </Text>
      </Pressable>
    </View>
  );
}

const ICON_SIZE = 52;

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md + 2,
  },
  cell: {
    width: '25%',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  iconWrap: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  tile: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBox: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  entryBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
  labelActive: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
});
