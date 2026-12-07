import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TRANSACTION_ROW_INSET, TransactionItem } from '@/components/dashboard/TransactionItem';
import { ListGroup, SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale, Transaction } from '@/types';

export type RecentTransactionsListProps = {
  items: Transaction[];
  categories: Category[];
  locale: Locale;
};

/** Son işlemler: başlık + "Tümünü gör" (→ /transactions) + beyaz grup içinde satırlar. Boşsa noTransactions. */
export function RecentTransactionsList({ items, categories, locale }: RecentTransactionsListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const action = { label: t('dashboard.viewAll'), onPress: () => router.push('/transactions') };

  if (items.length === 0) {
    return (
      <View style={styles.section}>
        <SectionTitle title={t('dashboard.recentTransactions')} action={action} />
        <View style={[styles.emptyCard, { backgroundColor: colors.surfaceContainerLowest }]}>
          <Text variant="bodyMd" color="onSurfaceVariant">
            {t('dashboard.noTransactions')}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ListGroup title={t('dashboard.recentTransactions')} action={action} inset={TRANSACTION_ROW_INSET}>
      {items.map((tx) => (
        <TransactionItem
          key={tx.id}
          transaction={tx}
          category={categoryById.get(tx.categoryId)}
          locale={locale}
          onPress={() => router.push({ pathname: '/transaction-edit', params: { id: tx.id } })}
        />
      ))}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  emptyCard: {
    borderRadius: 20,
    padding: spacing.lg,
  },
});
