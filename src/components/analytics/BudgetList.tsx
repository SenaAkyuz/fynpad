import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BudgetTile } from '@/components/analytics/BudgetTile';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { BudgetStatus, Category, Locale } from '@/types';

export type BudgetListProps = {
  budgets: BudgetStatus[];
  categories: Category[];
  locale: Locale;
  onAddPress: () => void;
  onItemPress: (status: BudgetStatus) => void;
};

type Cell = { kind: 'budget'; status: BudgetStatus } | { kind: 'add' };

/**
 * Aylık bütçeler: bölüm başlığı (+ sayı) ve yuvarlak "+" (ekle). Bütçeler 2 sütunlu kompakt halka
 * kartlarında; tek sayıda bütçe varsa son hücre "Bütçe ekle" karosu olur (ızgara boş kalmaz).
 * Boşken tek satırlık, dokunulabilir lime "+" kartı.
 */
export function BudgetList({ budgets, categories, locale, onAddPress, onItemPress }: BudgetListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const byId = new Map(categories.map((c) => [c.id, c]));

  const cells: Cell[] = budgets.map((status) => ({ kind: 'budget', status }));
  if (cells.length % 2 === 1) cells.push({ kind: 'add' });
  const rows: Cell[][] = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.headerTitle}>
          <SectionTitle
            title={t('analytics.budgets')}
            meta={budgets.length > 0 ? String(budgets.length) : undefined}
          />
        </View>
        <IconButton icon="plus" size={36} accessibilityLabel={t('analytics.addBudget')} onPress={onAddPress} />
      </View>

      {budgets.length === 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAddPress}
          style={({ pressed }) => [
            styles.empty,
            { backgroundColor: colors.surfaceContainerLowest },
            pressed && styles.pressed,
          ]}
        >
          <CategoryIcon icon="plus" size={44} selected />
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]} numberOfLines={1}>
            {t('analytics.empty.noBudgets')}
          </Text>
          <Icon name="chevron-right" size={18} color={colors.outline} />
        </Pressable>
      ) : (
        <View style={styles.grid}>
          {rows.map((row, ri) => (
            <View key={ri} style={styles.row}>
              {row.map((cell) =>
                cell.kind === 'budget' ? (
                  <BudgetTile
                    key={cell.status.budget.id}
                    status={cell.status}
                    category={byId.get(cell.status.budget.categoryId)}
                    locale={locale}
                    onPress={() => onItemPress(cell.status)}
                  />
                ) : (
                  <Pressable
                    key="add"
                    accessibilityRole="button"
                    accessibilityLabel={t('analytics.addBudget')}
                    onPress={onAddPress}
                    style={({ pressed }) => [
                      styles.addTile,
                      { borderColor: colors.outlineVariant },
                      pressed && styles.pressed,
                    ]}
                  >
                    <CategoryIcon icon="plus" size={44} selected />
                    <Text style={[styles.addText, { color: colors.onSurface }]} numberOfLines={1}>
                      {t('analytics.addBudget')}
                    </Text>
                  </Pressable>
                )
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: 2,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
  },
  grid: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  addTile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 14,
  },
  addText: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
  },
  emptyTitle: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 21,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});
