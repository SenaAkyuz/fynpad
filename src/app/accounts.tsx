import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { accountIcon, accountName, accountTone } from '@/components/accounts/accountMeta';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { NAV_ROW_INSET, NavRow } from '@/components/planning/NavRow';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useAccountBalances } from '@/hooks/useAccounts';
import { useInstallmentPlans } from '@/hooks/useInstallments';
import { totalsByCurrency, type AccountBalance } from '@/lib/accounts';
import { cardLimit } from '@/lib/creditCards';
import { unpostedByAccount } from '@/lib/installments';
import { formatCurrency } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';
import type { Account } from '@/types/account';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Hesaplar: para birimi başına özet (varlık / kart borcu / net) + hesap listesi.
 * Farklı para birimleri asla toplanmaz. Arşivlenenler varsayılan olarak gizli.
 */
export default function AccountsScreen() {
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const { accounts, balances, isLoading } = useAccountBalances();
  const [showArchived, setShowArchived] = useState(false);

  const active = useMemo(() => accounts.filter((a) => !a.archivedAt), [accounts]);
  const archived = useMemo(() => accounts.filter((a) => a.archivedAt), [accounts]);
  const totals = useMemo(() => totalsByCurrency(accounts, balances), [accounts, balances]);
  const { data: plans = [] } = useInstallmentPlans();
  // Kartta işlenmemiş taksit kalanı kullanılabilir limitten düşer.
  const installmentsByCard = useMemo(() => unpostedByAccount(plans), [plans]);

  const open = (a: Account) => router.push(`/account-detail?id=${a.id}`);

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={t('accounts.title')}
          right={
            <IconButton
              icon="plus"
              accessibilityLabel={t('accounts.add')}
              onPress={() => router.push('/account-edit')}
            />
          }
        />

        <View style={styles.content}>
          {isLoading && accounts.length === 0 ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : (
            <>
              {totals.length > 0 ? (
                <View style={[styles.summary, { backgroundColor: colors.hero }]}>
                  {totals.map((tot, i) => (
                    <View
                      key={tot.currency}
                      style={[styles.summaryRow, i > 0 && styles.summaryRowGap]}
                    >
                      <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                        {`${t('accounts.net')}, ${tot.currency}`}
                      </Text>
                      <AmountText
                        amount={fromCents(tot.netCents)}
                        currency={tot.currency}
                        locale={locale}
                        size={i === 0 ? 40 : 28}
                        color={colors.onHero}
                        dimColor={colors.onHeroVariant}
                      />
                      {tot.liabilitiesCents > 0 ? (
                        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                          {`${t('accounts.assets')} ${formatCurrency(fromCents(tot.assetsCents), tot.currency, locale)} · ${t('accounts.cardDebt')} ${formatCurrency(fromCents(tot.liabilitiesCents), tot.currency, locale)}`}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {active.length >= 2 ? (
                <Button
                  label={t('accounts.transfer')}
                  variant="secondary"
                  icon="arrow-left-right"
                  onPress={() => router.push('/transfer-edit')}
                />
              ) : null}

              <ListGroup>
                {active.map((a) => (
                  <AccountListItem
                    key={a.id}
                    account={a}
                    balance={balances.get(a.id)}
                    installmentCents={installmentsByCard.get(a.id) ?? 0}
                    locale={locale}
                    onPress={() => open(a)}
                  />
                ))}
              </ListGroup>

              {/* Net varlık: hesaplar + borç/alacak + taksitler; ayrıntı ayrı ekranda. */}
              <ListGroup inset={NAV_ROW_INSET}>
                <NavRow
                  icon="scale"
                  label={t('netWorth.title')}
                  onPress={() => router.push('/net-worth')}
                />
                <NavRow
                  icon="users"
                  label={t('debts.title')}
                  onPress={() => router.push('/debts')}
                />
              </ListGroup>

              {archived.length > 0 ? (
                <View style={styles.archived}>
                  <MotionPressable scaleTo={PRESS_SCALE.card}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showArchived }}
                    onPress={() => setShowArchived((v) => !v)}
                    style={({ pressed }) => [styles.archivedToggle, pressed && styles.pressed]}
                  >
                    <Text variant="labelMd" color="onSurfaceVariant">
                      {`${showArchived ? t('accounts.hideArchived') : t('accounts.showArchived')} (${archived.length})`}
                    </Text>
                    <Icon
                      name={showArchived ? 'chevron-down' : 'chevron-right'}
                      size={16}
                      color={colors.onSurfaceVariant}
                    />
                  </MotionPressable>
                  {showArchived ? (
                    <ListGroup>
                      {archived.map((a) => (
                        <AccountListItem
                          key={a.id}
                          account={a}
                          balance={balances.get(a.id)}
                          locale={locale}
                          onPress={() => open(a)}
                        />
                      ))}
                    </ListGroup>
                  ) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

/** Hesap satırı: tür ikonu, ad + tür (kartta kullanılabilir limit), sağda bakiye. */
function AccountListItem({
  account,
  balance,
  installmentCents = 0,
  locale,
  onPress,
}: {
  account: Account;
  balance: AccountBalance | undefined;
  installmentCents?: number;
  locale: Locale;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const cents = balance?.balanceCents ?? 0;
  const name = accountName(account, t);

  let subtitle = t(`accounts.types.${account.type}`);
  if (account.type === 'credit_card') {
    const card = cardLimit(account, cents, installmentCents);
    if (card.overLimitCents > 0) {
      subtitle = t('accounts.overLimit', {
        amount: formatCurrency(fromCents(card.overLimitCents), account.currency, locale),
      });
    } else if (card.availableCents != null) {
      subtitle = t('accounts.available', {
        amount: formatCurrency(fromCents(card.availableCents), account.currency, locale),
      });
    }
  }
  if (account.archivedAt) subtitle = `${subtitle}, ${t('accounts.archivedBadge')}`;

  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatCurrency(fromCents(cents), account.currency, locale)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <CategoryIcon icon={accountIcon(account)} tone={accountTone(account)} size={40} />
      <View style={styles.itemText}>
        <Text variant="labelMd" numberOfLines={1} style={styles.itemName}>
          {name}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <AmountText
        amount={fromCents(cents)}
        currency={account.currency}
        locale={locale}
        size={15}
        weight="600"
        color={cents < 0 ? colors.tertiary : colors.onSurface}
        dimColor={colors.onSurfaceVariant}
      />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  loading: { paddingVertical: spacing.stackLg, alignItems: 'center' },
  summary: { borderRadius: radii.xl, padding: 20 },
  summaryRow: { gap: 4 },
  summaryRowGap: { marginTop: 16 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    minHeight: 64,
  },
  itemText: { flex: 1, gap: 2 },
  itemName: { fontSize: 15 },
  archived: { gap: spacing.md },
  archivedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 4,
    alignSelf: 'flex-start',
  },
  pressed: { opacity: 0.7 },
});
