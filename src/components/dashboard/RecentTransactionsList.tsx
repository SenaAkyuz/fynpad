import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { groupTransactionsByDay, TransactionDayCard } from '@/components/dashboard/TransactionDayGroup';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale, Transaction } from '@/types';
import { useRouter } from '@/lib/navigation';

export type RecentTransactionsListProps = {
  items: Transaction[];
  categories: Category[];
  locale: Locale;
};

/**
 * Son işlemler: SectionTitle (adet + "Tümü" → /transactions) + güne göre ayrı beyaz kartlar
 * (gün başlığı + günün neti + satırlar). Boşsa noTransactions.
 */
export function RecentTransactionsList({ items, categories, locale }: RecentTransactionsListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const days = useMemo(() => groupTransactionsByDay(items), [items]);
  const action = {
    label: t('dashboard.viewAllShort', { defaultValue: 'Tümü' }),
    onPress: () => router.push('/transactions'),
  };
  const openItem = useCallback(
    (tx: Transaction) => router.push({ pathname: '/transaction-edit', params: { id: tx.id } }),
    [router]
  );

  if (items.length === 0) {
    return (
      <View style={styles.section}>
        <SectionTitle title={t('dashboard.recentTransactions')} action={action} />
        <View style={[styles.emptyCard, { backgroundColor: colors.surfaceContainerLowest }]}>
          <CategoryIcon icon="file-text" size={48} />
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.emptyText}>
            {t('dashboard.noTransactions')}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <SectionTitle title={t('dashboard.recentTransactions')} meta={String(items.length)} action={action} />
      <View style={styles.days}>
        {days.map((day) => (
          <TransactionDayCard
            key={day.date}
            day={day}
            categoryById={categoryById}
            locale={locale}
            onPressItem={openItem}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  days: {
    gap: 10,
  },
  emptyCard: {
    borderRadius: 20,
    padding: spacing.lg,
    paddingVertical: 28,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyText: {
    textAlign: 'center',
  },
});
