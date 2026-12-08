import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { accountIcon, accountName, accountTone } from '@/components/accounts/accountMeta';
import {
  formatDayLabel,
  RowDivider,
  DAY_CARD_RADIUS,
} from '@/components/dashboard/TransactionDayGroup';
import { TRANSACTION_ROW_INSET, TransactionItem } from '@/components/dashboard/TransactionItem';
import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useAccountBalances } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { accountHistory, creditCardSummary, type AccountHistoryEntry } from '@/lib/accounts';
import { formatCurrency } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';
import type { Account, Transfer } from '@/types/account';

/**
 * Hesap detayı: güncel bakiye (kartta borç / kullanılabilir limit ayrı) + hesap geçmişi.
 * Geçmişte gelir/gider işlemleri ve transferler birlikte, gün kartlarında listelenir;
 * transferler ayrı satır tipinde gösterilir (gelir/gider değildir).
 */
export default function AccountDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const { accounts, balances, transactions, transfers, isLoading } = useAccountBalances();
  const { data: categories = [] } = useCategories();

  const account = accounts.find((a) => a.id === id) ?? null;

  // Hesap silindiyse (ör. düzenleme ekranından) bu ekran kendini kapatır.
  useEffect(() => {
    if (!isLoading && !account && router.canGoBack()) router.back();
  }, [isLoading, account, router]);

  const defaultId = useMemo(
    () => accounts.find((a) => a.isDefault && a.currency === account?.currency)?.id,
    [accounts, account?.currency]
  );
  const history = useMemo(
    () => (account ? accountHistory(account, transactions, transfers, defaultId) : []),
    [account, transactions, transfers, defaultId]
  );
  const days = useMemo(() => {
    const map = new Map<string, AccountHistoryEntry[]>();
    for (const e of history) {
      const list = map.get(e.date);
      if (list) list.push(e);
      else map.set(e.date, [e]);
    }
    return Array.from(map.entries());
  }, [history]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const nameById = useMemo(
    () => new Map(accounts.map((a) => [a.id, accountName(a, t)])),
    [accounts, t]
  );

  if (!account) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }

  const cents = balances.get(account.id)?.balanceCents ?? 0;

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title={accountName(account, t)}
          subtitle={`${t(`accounts.types.${account.type}`)}, ${account.currency}`}
          right={
            <IconButton
              icon="edit-3"
              accessibilityLabel={t('accounts.edit.editTitle')}
              onPress={() => router.push(`/account-edit?id=${account.id}`)}
            />
          }
        />

        <View style={styles.content}>
          <BalanceHero account={account} cents={cents} locale={locale} />

          <View style={styles.section}>
            <Text
              variant="labelMd"
              color="onSurfaceVariant"
              accessibilityRole="header"
              style={styles.sectionTitle}
            >
              {t('accounts.history')}
            </Text>
            {days.length === 0 ? (
              <View style={[styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
                <CategoryIcon icon={accountIcon(account)} tone={accountTone(account)} size={48} />
                <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
                  {t('accounts.noHistory')}
                </Text>
              </View>
            ) : (
              days.map(([date, entries]) => (
                <View
                  key={date}
                  style={[styles.dayCard, { backgroundColor: colors.surfaceContainerLowest }]}
                >
                  <Text variant="labelMd" accessibilityRole="header" style={styles.dayLabel}>
                    {formatDayLabel(date, locale)}
                  </Text>
                  {entries.map((e, i) => (
                    <Fragment key={e.kind === 'transfer' ? e.transfer.id : e.transaction.id}>
                      {i > 0 ? <RowDivider /> : null}
                      {e.kind === 'transaction' ? (
                        <TransactionItem
                          transaction={e.transaction}
                          category={categoryById.get(e.transaction.categoryId)}
                          locale={locale}
                          onPress={() => router.push(`/transaction-edit?id=${e.transaction.id}`)}
                        />
                      ) : (
                        <TransferRow
                          transfer={e.transfer}
                          direction={e.direction}
                          otherName={
                            nameById.get(
                              e.direction === 'in'
                                ? e.transfer.fromAccountId
                                : e.transfer.toAccountId
                            ) ?? ''
                          }
                          account={account}
                          locale={locale}
                          onPress={() => router.push(`/transfer-edit?id=${e.transfer.id}`)}
                        />
                      )}
                    </Fragment>
                  ))}
                  <View style={styles.dayFoot} />
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function BalanceHero({
  account,
  cents,
  locale,
}: {
  account: Account;
  cents: number;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isCard = account.type === 'credit_card';
  const card = isCard ? creditCardSummary(account, cents) : null;
  const money = (c: number) => formatCurrency(fromCents(c), account.currency, locale);

  const label = isCard
    ? card!.creditCents > 0
      ? t('accounts.overpaid')
      : t('accounts.debt')
    : t('dashboard.totalBalance');
  const shown = isCard ? (card!.creditCents > 0 ? card!.creditCents : card!.debtCents) : cents;

  return (
    <View style={[styles.hero, { backgroundColor: colors.hero }]}>
      <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
        {label}
      </Text>
      <AmountText
        amount={fromCents(shown)}
        currency={account.currency}
        locale={locale}
        size={44}
        color={colors.onHero}
        dimColor={colors.onHeroVariant}
      />
      {card && account.creditLimit != null ? (
        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
          {card.overLimitCents > 0
            ? t('accounts.overLimit', { amount: money(card.overLimitCents) })
            : `${t('accounts.available', { amount: money(card.availableCents ?? 0) })}   ${t('accounts.limitOf', { amount: money(Math.round(account.creditLimit * 100)) })}`}
        </Text>
      ) : null}
    </View>
  );
}

function TransferRow({
  transfer,
  direction,
  otherName,
  account,
  locale,
  onPress,
}: {
  transfer: Transfer;
  direction: 'in' | 'out';
  otherName: string;
  account: Account;
  locale: Locale;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const incoming = direction === 'in';
  const amount = incoming ? transfer.toAmount : transfer.fromAmount;
  const title = transfer.note ?? t(incoming ? 'accounts.transferIn' : 'accounts.transferOut');
  const subtitle = t(incoming ? 'accounts.transferFrom' : 'accounts.transferTo', {
    name: otherName,
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <CategoryIcon icon="arrow-left-right" tone="neutral" size={44} />
      <View style={styles.rowText}>
        <Text variant="labelMd" numberOfLines={1} style={styles.rowTitle}>
          {title}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <AmountText
        amount={incoming ? amount : -amount}
        signed
        currency={account.currency}
        locale={locale}
        size={16}
        weight="600"
        color={colors.onSurfaceVariant}
        dimColor={colors.onSurfaceVariant}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  section: { gap: spacing.md },
  sectionTitle: { paddingHorizontal: 4 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 28, borderRadius: radii.xl - 4 },
  centered: { textAlign: 'center' },
  dayCard: { borderRadius: DAY_CARD_RADIUS, overflow: 'hidden' },
  dayLabel: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2, fontSize: 14 },
  dayFoot: { height: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TRANSACTION_ROW_INSET - 16 - 44,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15 },
  pressed: { opacity: 0.7 },
});
