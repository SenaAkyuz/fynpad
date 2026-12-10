import { useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { accountIcon, accountName } from '@/components/accounts/accountMeta';
import { CreditCardPanel } from '@/components/accounts/CreditCardPanel';
import {
  formatDayLabel,
  RowDivider,
  DAY_CARD_RADIUS,
} from '@/components/dashboard/TransactionDayGroup';
import { TRANSACTION_ROW_INSET, TransactionItem } from '@/components/dashboard/TransactionItem';
import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useCategories } from '@/hooks/useCategories';
import { usePlanningData } from '@/hooks/usePlanning';
import { accountHistory, type AccountHistoryEntry } from '@/lib/accounts';
import { cardLimit } from '@/lib/creditCards';
import { unpostedByAccount } from '@/lib/installments';
import { formatCurrency } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';
import type { Account, Transfer } from '@/types/account';
import type { Debt, DebtPayment } from '@/types/debt';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Hesap detayı: güncel bakiye (kartta borç / kullanılabilir limit ayrı) + hesap geçmişi.
 * Geçmişte gelir/gider işlemleri ve transferler birlikte, gün kartlarında listelenir;
 * transferler ayrı satır tipinde gösterilir (gelir/gider değildir).
 */
export default function AccountDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const {
    accounts,
    balances,
    transactions,
    transfers,
    plans,
    debts,
    debtPayments,
    statements,
    isLoading,
  } = usePlanningData();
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
    () =>
      account
        ? accountHistory(account, transactions, transfers, defaultId, {
            debts,
            payments: debtPayments,
          })
        : [],
    [account, transactions, transfers, defaultId, debts, debtPayments]
  );
  const cardPlans = useMemo(() => plans.filter((p) => p.accountId === id), [plans, id]);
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
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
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
          <BalanceHero
            account={account}
            cents={cents}
            installmentCents={unpostedByAccount(cardPlans).get(account.id) ?? 0}
            locale={locale}
          />
          {account.type === 'credit_card' ? (
            <CreditCardPanel
              account={account}
              debtCents={Math.max(0, -cents)}
              statement={statements.get(account.id) ?? null}
              plans={cardPlans}
              categoryById={categoryById}
              locale={locale}
            />
          ) : null}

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
              <EmptyState icon={accountIcon(account)} body={t('accounts.noHistory')} />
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
                    <Fragment key={entryKey(e)}>
                      {i > 0 ? <RowDivider /> : null}
                      {e.kind === 'debt' ? (
                        <DebtFlowRow
                          debt={e.debt}
                          payment={e.payment}
                          cents={e.cents}
                          account={account}
                          locale={locale}
                          onPress={() => router.push(`/debt-edit?id=${e.debt.id}`)}
                        />
                      ) : e.kind === 'transaction' ? (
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

function entryKey(e: AccountHistoryEntry): string {
  if (e.kind === 'transfer') return e.transfer.id;
  if (e.kind === 'debt') return e.payment ? `pay-${e.payment.id}` : `debt-${e.debt.id}`;
  return e.transaction.id;
}

function BalanceHero({
  account,
  cents,
  installmentCents,
  locale,
}: {
  account: Account;
  cents: number;
  installmentCents: number;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isCard = account.type === 'credit_card';
  const card = isCard ? cardLimit(account, cents, installmentCents) : null;
  const money = (c: number) => formatCurrency(fromCents(c), account.currency, locale);

  const label = isCard
    ? card!.creditCents > 0
      ? t('accounts.overpaid')
      : t('accounts.debt')
    : t('accounts.balance');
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
      {card && card.usedRatio != null ? (
        <View
          style={[styles.track, { backgroundColor: colors.onHeroVariant + '33' }]}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(card.usedRatio * 100) }}
        >
          <View
            style={[
              styles.fill,
              {
                width: `${Math.round(card.usedRatio * 100)}%`,
                backgroundColor: card.overLimitCents > 0 ? colors.tertiary : colors.onHero,
              },
            ]}
          />
        </View>
      ) : null}
      {card && card.installmentCents > 0 ? (
        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
          {t('cards.installmentsBlocked', { amount: money(card.installmentCents) })}
        </Text>
      ) : null}
    </View>
  );
}

function DebtFlowRow({
  debt,
  payment,
  cents,
  account,
  locale,
  onPress,
}: {
  debt: Debt;
  payment: DebtPayment | null;
  cents: number;
  account: Account;
  locale: Locale;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const lent = debt.direction === 'lent';
  const title = payment
    ? t(lent ? 'debts.flow.collected' : 'debts.flow.repaid', { name: debt.personName })
    : t(lent ? 'debts.flow.lent' : 'debts.flow.borrowed', { name: debt.personName });
  const subtitle = t('debts.flow.note');
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <CategoryIcon icon="users" tone="neutral" size={44} />
      <View style={styles.rowText}>
        <Text variant="labelMd" numberOfLines={1} style={styles.rowTitle}>
          {title}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <AmountText
        amount={fromCents(cents)}
        signed
        currency={account.currency}
        locale={locale}
        size={16}
        weight="600"
        color={colors.onSurfaceVariant}
        dimColor={colors.onSurfaceVariant}
      />
    </MotionPressable>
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
    <MotionPressable scaleTo={PRESS_SCALE.card}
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
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 8 },
  fill: { height: 6, borderRadius: 3 },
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
