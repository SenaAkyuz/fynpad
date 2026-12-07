import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CategoryEditModal, tileIconColor } from '@/components/quick-add/CategoryEditModal';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, CategoryKind } from '@/types';

/** Maket: 36pt yuvarlatılmış kare (r10), kategorinin kayıtlı renginde, 17pt beyaz ikon. */
const ICON_SIZE = 36;
/** Ayırıcı ikon hizasından başlar: satır padding (16) + ikon (36) + boşluk (14) = 66. */
const ROW_INSET = spacing.lg + ICON_SIZE + 14;

/** Modal durumu: kapalı | yeni oluştur | mevcut özel kategoriyi düzenle. */
type ModalState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; category: Category };

/**
 * Kategori yönetim ekranı (Part 10). Income/Expense filtreli liste; default'lar üstte (badge),
 * custom'lar altta alfabetik (tap → düzenle/sil). Sağ üst + ile yeni kategori.
 */
export default function CategoriesScreen() {
  const { t } = useTranslation();
  const { data: categories = [], isLoading } = useCategories();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });

  const { defaults, custom } = useMemo(() => {
    const ofKind = categories.filter((c) => c.kind === kind);
    return {
      defaults: ofKind.filter((c) => c.isDefault).sort((a, b) => a.sortOrder - b.sortOrder),
      custom: ofKind.filter((c) => !c.isDefault).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [categories, kind]);

  const filterOptions: SegmentOption[] = [
    { value: 'income', label: t('categoriesScreen.filterIncome') },
    { value: 'expense', label: t('categoriesScreen.filterExpense') },
  ];

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('categoriesScreen.title')}
        right={
          <IconButton
            icon="plus"
            accessibilityLabel={t('categoriesScreen.addNew')}
            onPress={() => setModal({ mode: 'create' })}
          />
        }
      />

      <View style={styles.filter}>
        <SegmentedControl options={filterOptions} value={kind} onChange={(v) => setKind(v as CategoryKind)} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <View style={styles.loading}>
            <Spinner />
          </View>
        ) : (
          <>
            {defaults.length > 0 ? (
              <ListGroup inset={ROW_INSET}>
                {defaults.map((c) => (
                  <CategoryRow key={c.id} category={c} />
                ))}
              </ListGroup>
            ) : null}

            {custom.length > 0 ? (
              <Text variant="labelMd" color="onSurfaceVariant" style={styles.customHeader}>
                {t('categoriesScreen.customCount', { count: custom.length })}
              </Text>
            ) : null}

            {custom.length > 0 ? (
              <ListGroup inset={ROW_INSET}>
                {custom.map((c) => (
                  <CategoryRow
                    key={c.id}
                    category={c}
                    onPress={() => setModal({ mode: 'edit', category: c })}
                  />
                ))}
              </ListGroup>
            ) : (
              <EmptyCustom onCreate={() => setModal({ mode: 'create' })} />
            )}
          </>
        )}
      </ScrollView>

      {modal.mode !== 'closed' ? (
        <CategoryEditModal
          visible
          kind={kind}
          category={modal.mode === 'edit' ? modal.category : null}
          onClose={() => setModal({ mode: 'closed' })}
          onCreated={() => setModal({ mode: 'closed' })}
          onUpdated={() => setModal({ mode: 'closed' })}
          onDeleted={() => setModal({ mode: 'closed' })}
        />
      ) : null}
    </Screen>
  );
}

/**
 * Özel kategori yokken (States.dc.html boş durum): beyaz kart (r20) tamamı dokunulabilir,
 * 56pt lime daire + mürekkep ikon, 17/600 başlık, 14pt soluk açıklama.
 */
function EmptyCustom({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('categoriesScreen.addNew')}
      onPress={onCreate}
      style={({ pressed }) => [
        styles.empty,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <CategoryIcon icon="plus" tone="lime" size={56} />
      <Text variant="bodyLg" style={styles.emptyTitle}>
        {t('categoriesScreen.emptyCustom')}
      </Text>
      <Text variant="labelMd" color="onSurfaceVariant" style={styles.emptyBody}>
        {t('categoriesScreen.emptyCustomHint', {
          defaultValue: 'Sağ üstteki + ile kendi kategorini ekleyebilirsin.',
        })}
      </Text>
    </Pressable>
  );
}

/** Liste satırı: kategori renginde kare karo + ad + (Varsayılan rozeti | chevron). */
function CategoryRow({ category, onPress }: { category: Category; onPress?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const onLongPress = () => {
    if (category.isDefault) {
      Alert.alert('', t('categoryEdit.defaultCannotDelete'));
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed && onPress ? colors.surfaceContainer : 'transparent',
        },
      ]}
    >
      <View style={styles.rowLeft}>
        <View style={[styles.tile, { backgroundColor: category.color || colors.onSurfaceVariant }]}>
          <Icon
            name={(category.icon || 'more-horizontal') as IconName}
            size={17}
            color={tileIconColor(category.color || colors.onSurfaceVariant)}
            strokeWidth={1.9}
          />
        </View>
        <Text variant="labelMd" numberOfLines={1} style={styles.rowName}>
          {t(category.name)}
        </Text>
      </View>

      {category.isDefault ? (
        <View style={[styles.badge, { backgroundColor: colors.surfaceContainer }]}>
          <Text variant="labelSm" color="onSurfaceVariant">
            {t('categoriesScreen.defaultBadge')}
          </Text>
        </View>
      ) : (
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filter: {
    paddingHorizontal: spacing.lg,
    paddingTop: 2,
    paddingBottom: spacing.lg + 2,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.stackLg,
    gap: spacing.lg + 2,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  customHeader: {
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    gap: spacing.md,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.md - 2,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  pressed: {
    opacity: 0.85,
  },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    textAlign: 'center',
  },
  tile: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowName: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
});
