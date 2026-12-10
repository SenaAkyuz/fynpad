import { Fragment, useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { EASE_OUT } from '@/components/ui/MotionPressable';

import {
  DAY_CARD_RADIUS,
  DayHeader,
  groupTransactionsByDay,
  RowDivider,
} from '@/components/dashboard/TransactionDayGroup';
import { TransactionItem } from '@/components/dashboard/TransactionItem';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale, Transaction } from '@/types';
import { useRouter } from '@/lib/navigation';
import { SwipeableTransactionRow } from '@/components/dashboard/SwipeableTransactionRow';

export type RecentTransactionsListProps = {
  items: Transaction[];
  categories: Category[];
  locale: Locale;
  /** Boş durum metni (ör. seçili para biriminde işlem yok); verilmezse genel metin. */
  emptyText?: string;
};

/**
 * Son işlemler: SectionTitle ("Tümü" → /transactions) + tek beyaz kart; günler kart içinde
 * soluk başlıklarla ayrılır. Boşsa ortak boş durum.
 */
export function RecentTransactionsList({
  items,
  categories,
  locale,
  emptyText,
}: RecentTransactionsListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  // Yeni eklenen işlem yerine süzülerek girer, silinen solar, kalanlar kayarak yer açar. İlk
  // açılışta satırlar tek tek canlanmaz (bölüm bir bütün olarak girer).
  const reduceMotion = useReducedMotion();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  const rowEntering = !reduceMotion && mounted.current ? FadeIn.duration(220).easing(EASE_OUT) : undefined;
  const rowExiting = reduceMotion ? undefined : FadeOut.duration(150);
  const rowLayout = reduceMotion ? undefined : LinearTransition.duration(220).easing(EASE_OUT);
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
            {emptyText ?? t('dashboard.noTransactions')}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <SectionTitle title={t('dashboard.recentTransactions')} action={action} />
      {/* Tek kart: günler kartın içinde soluk başlıklarla ayrılır (gün başına ayrı kart kalabalık). */}
      <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
        {days.map((day, d) => (
          <Fragment key={day.date}>
            {d > 0 ? <View style={[styles.dayRule, { backgroundColor: colors.surfaceContainerHigh }]} /> : null}
            <DayHeader date={day.date} items={day.items} locale={locale} />
            {day.items.map((tx, i) => (
              <Animated.View key={tx.id} entering={rowEntering} exiting={rowExiting} layout={rowLayout}>
                {i > 0 ? <RowDivider /> : null}
                <SwipeableTransactionRow transaction={tx} onEdit={() => openItem(tx)}>
                  <TransactionItem
                    transaction={tx}
                    category={categoryById.get(tx.categoryId)}
                    locale={locale}
                    onPress={() => openItem(tx)}
                  />
                </SwipeableTransactionRow>
              </Animated.View>
            ))}
          </Fragment>
        ))}
        <View style={styles.cardFoot} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  card: {
    borderRadius: DAY_CARD_RADIUS,
    overflow: 'hidden',
  },
  dayRule: {
    height: 1,
    marginTop: 4,
  },
  cardFoot: {
    height: 4,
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
