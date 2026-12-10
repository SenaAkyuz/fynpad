import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { CategoryEditModal } from '@/components/quick-add/CategoryEditModal';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { categoryLabel } from '@/lib/categories';
import type { Category, CategoryKind } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';
import { appAlert } from '@/lib/appAlert';

/** İşlem listesiyle aynı 40pt nötr kategori karosu. */
const ICON_SIZE = 40;
/** Ayırıcı metin hizasından başlar: satır padding (16) + ikon (40) + boşluk (12). */
const ROW_INSET = spacing.lg + ICON_SIZE + 12;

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
        <SegmentedControl tone="filter" options={filterOptions} value={kind} onChange={(v) => setKind(v as CategoryKind)} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <View style={styles.loading}>
            <Spinner />
          </View>
        ) : (
          <>
            {/* Her satırda "Varsayılan" rozeti yerine tek grup başlığı. */}
            {defaults.length > 0 ? (
              <ListGroup title={t('categoriesScreen.defaults')} titleVariant="small" inset={ROW_INSET}>
                {defaults.map((c) => (
                  <CategoryRow key={c.id} category={c} />
                ))}
              </ListGroup>
            ) : null}

            {custom.length > 0 ? (
              <ListGroup title={t('categoriesScreen.custom')} titleVariant="small" inset={ROW_INSET}>
                {custom.map((c) => (
                  <CategoryRow
                    key={c.id}
                    category={c}
                    onPress={() => setModal({ mode: 'edit', category: c })}
                  />
                ))}
              </ListGroup>
            ) : (
              <EmptyState
                icon="plus"
                body={t('categoriesScreen.emptyCustom')}
                accessibilityLabel={t('categoriesScreen.addNew')}
                onPress={() => setModal({ mode: 'create' })}
              />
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

/** Liste satırı: işlem listesindeki ortak ikon karosu + ad (+ özel kategoride chevron). */
function CategoryRow({ category, onPress }: { category: Category; onPress?: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const onLongPress = () => {
    if (category.isDefault) {
      appAlert('', t('categoryEdit.defaultCannotDelete'));
    }
  };

  return (
    <MotionPressable scaleTo={PRESS_SCALE.row}
      accessibilityRole={onPress ? 'button' : 'text'}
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
        <CategoryIcon category={category} size={ICON_SIZE} />
        <Text variant="labelMd" numberOfLines={1} style={styles.rowName}>
          {categoryLabel(category, t)}
        </Text>
      </View>

      {category.isDefault ? null : (
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      )}
    </MotionPressable>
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
    gap: 12,
    flex: 1,
  },
  rowName: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
});
