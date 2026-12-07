import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CategoryEditModal } from '@/components/quick-add/CategoryEditModal';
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
              <ListGroup inset={66}>
                {defaults.map((c) => (
                  <CategoryRow key={c.id} category={c} />
                ))}
              </ListGroup>
            ) : null}

            <Text variant="labelMd" color="onSurfaceVariant" style={styles.customHeader}>
              {custom.length > 0
                ? t('categoriesScreen.customCount', { count: custom.length })
                : t('categoriesScreen.emptyCustom')}
            </Text>

            {custom.length > 0 ? (
              <ListGroup inset={66}>
                {custom.map((c) => (
                  <CategoryRow
                    key={c.id}
                    category={c}
                    onPress={() => setModal({ mode: 'edit', category: c })}
                  />
                ))}
              </ListGroup>
            ) : null}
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

/** Liste satırı: renkli ikon + ad + (chevron | Varsayılan badge). */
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
        <View style={[styles.iconBox, { backgroundColor: category.color }]}>
          <Icon name={category.icon as IconName} size={18} color="#ffffff" strokeWidth={2} />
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
        <Icon name="chevron-right" size={20} color={colors.onSurfaceVariant} strokeWidth={2} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filter: {
    paddingHorizontal: spacing.containerMargin - 4,
    paddingBottom: spacing.lg + 2,
  },
  content: {
    paddingHorizontal: spacing.containerMargin - 4,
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
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowName: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
});
