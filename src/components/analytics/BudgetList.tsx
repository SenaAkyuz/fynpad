import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BudgetItem } from '@/components/analytics/BudgetItem';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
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

/**
 * Aylık bütçeler bölümü: başlık + yuvarlak "+" (ekle). Boşken dokunulabilir boş durum kartı.
 * Her bütçe ayrı beyaz kart (BudgetItem).
 */
export function BudgetList({ budgets, categories, locale, onAddPress, onItemPress }: BudgetListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const byId = new Map(categories.map((c) => [c.id, c]));

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="headlineSm" accessibilityRole="header" style={styles.title}>
          {t('analytics.budgets')}
        </Text>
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
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="award" size={26} color={colors.onSurface} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>{t('analytics.empty.noBudgets')}</Text>
          <Text variant="labelMd" color="onSurfaceVariant" style={styles.emptyBody}>
            {t('analytics.empty.noBudgetsHint')}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.list}>
          {budgets.map((status) => (
            <BudgetItem
              key={status.budget.id}
              status={status}
              category={byId.get(status.budget.categoryId)}
              locale={locale}
              onPress={() => onItemPress(status)}
            />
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
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: 2,
  },
  title: {
    flex: 1,
    fontSize: 19,
    lineHeight: 24,
  },
  list: {
    gap: 10,
  },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  pressed: {
    opacity: 0.8,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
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
});
