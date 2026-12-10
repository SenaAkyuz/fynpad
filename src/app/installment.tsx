import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { accountName } from '@/components/accounts/accountMeta';
import { ValueRow } from '@/components/planning/ValueRow';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { useAccounts } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useInstallmentPlanAction, useInstallmentPlans } from '@/hooks/useInstallments';
import { useTransactions } from '@/hooks/useTransactions';
import { categoryLabel } from '@/lib/categories';
import { formatCurrency, formatShortDate } from '@/lib/format';
import { unpostedRemainingCents, upcomingInstallments } from '@/lib/installments';
import { fromCents, toCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';
import { appAlert } from '@/lib/appAlert';

/**
 * Taksit planı detayı: kalan borç, işlenen ve gelecek taksitler; erken kapatma, kısmi iade,
 * iptal. Eylemler sunucuda atomik çalışır ve çevrimiçi olmayı gerektirir.
 */
export default function InstallmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const { data: plans = [], isLoading } = useInstallmentPlans();
  const { data: transactions = [] } = useTransactions();
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const action = useInstallmentPlanAction();
  const [refunding, setRefunding] = useState(false);
  const [refundAmount, setRefundAmount] = useState(0);

  const plan = plans.find((p) => p.id === id) ?? null;

  useEffect(() => {
    if (!isLoading && !plan && router.canGoBack()) router.back();
  }, [isLoading, plan, router]);

  const posted = useMemo(
    () =>
      transactions
        .filter((tx) => tx.installmentPlanId === id)
        .sort((a, b) => (a.installmentNo ?? 0) - (b.installmentNo ?? 0)),
    [transactions, id]
  );

  if (!plan) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }

  const money = (c: number) => formatCurrency(fromCents(c), plan.currency, locale);
  const category = categories.find((c) => c.id === plan.categoryId);
  const card = accounts.find((a) => a.id === plan.accountId);
  const title = plan.note || (category ? categoryLabel(category, t) : t('installments.title'));
  const left = unpostedRemainingCents(plan);
  const upcoming = upcomingInstallments(plan);
  const active = plan.status === 'active';
  const busy = action.isPending;

  const run = (a: Parameters<typeof action.mutate>[0], done?: () => void) =>
    action.mutate(a, {
      onSuccess: () => done?.(),
      onError: (e) =>
        appAlert(
          t('installments.actionFailed'),
          (e as { message?: string }).message === 'refund_exceeds_remaining'
            ? t('installments.refundTooMuch')
            : undefined
        ),
    });

  const confirmClose = () =>
    appAlert(
      t('installments.closeTitle'),
      t('installments.closeMessage', { amount: money(left) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('installments.close'), onPress: () => run({ kind: 'close', id: plan.id }) },
      ]
    );

  const confirmCancel = () =>
    appAlert(t('installments.cancelTitle'), t('installments.cancelMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('installments.cancelPlan'),
        style: 'destructive',
        onPress: () => run({ kind: 'cancel', id: plan.id }),
      },
    ]);

  const submitRefund = () => {
    const cents = toCents(refundAmount);
    if (cents <= 0 || cents > left) {
      appAlert(t('installments.refundTooMuch'));
      return;
    }
    run(
      { kind: 'refund', id: plan.id, amount: refundAmount, expectedRefunded: plan.refundedAmount },
      () => {
        setRefunding(false);
        setRefundAmount(0);
      }
    );
  };

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader title={title} subtitle={card ? accountName(card, t) : undefined} />
        <View style={styles.content}>
          <View style={[styles.hero, { backgroundColor: colors.hero }]}>
            <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
              {active ? t('installments.remaining') : t(`installments.status.${plan.status}`)}
            </Text>
            <AmountText
              amount={fromCents(active ? left : toCents(plan.totalAmount))}
              currency={plan.currency}
              locale={locale}
              size={44}
              color={colors.onHero}
              dimColor={colors.onHeroVariant}
            />
            <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
              {/* Devam ederken kredi kartı panelindeki ilerlemeyle aynı dil: "2/6 taksit". */}
              {active
                ? t('installments.progress', {
                    no: plan.generatedCount,
                    count: plan.installmentCount,
                  })
                : t('installments.countOption', { count: plan.installmentCount })}
            </Text>
          </View>

          {/* Hero'daki tutar burada tekrarlanmaz: devam ederken kalan, bitince toplam hero'da. */}
          <ListGroup title={t('installments.overview')} titleVariant="small">
            {active ? (
              <ValueRow label={t('installments.total')} value={money(toCents(plan.totalAmount))} />
            ) : null}
            <ValueRow label={t('installments.posted')} value={money(toCents(plan.postedAmount))} />
            {plan.refundedAmount > 0 && plan.status !== 'cancelled' ? (
              <ValueRow
                label={t('installments.refunded')}
                value={money(toCents(plan.refundedAmount))}
              />
            ) : null}
          </ListGroup>

          {posted.length + upcoming.length > 0 ? (
            <ListGroup title={t('installments.schedule')} titleVariant="small">
              {posted.map((tx) => (
                <ValueRow
                  key={tx.id}
                  label={
                    plan.status === 'closed' && tx.installmentNo === posted.at(-1)?.installmentNo
                      ? t('installments.closedEarlyRow')
                      : t('installments.nth', { no: tx.installmentNo ?? 0 })
                  }
                  hint={`${formatShortDate(tx.date, locale)}, ${t('installments.postedShort')}`}
                  value={money(toCents(tx.amount))}
                />
              ))}
              {upcoming.map((u) => (
                <ValueRow
                  key={u.no}
                  label={t('installments.nth', { no: u.no })}
                  hint={formatShortDate(u.date, locale)}
                  value={money(u.cents)}
                />
              ))}
            </ListGroup>
          ) : null}

          {active ? (
            <View style={styles.actions}>
              {!isOnline ? (
                <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
                  {t('installments.needsOnline')}
                </Text>
              ) : null}
              {refunding ? (
                <View style={[styles.refund, { backgroundColor: colors.surfaceContainerLowest }]}>
                  <Text variant="labelMd" color="onSurfaceVariant">
                    {t('installments.refundHint', { amount: money(left) })}
                  </Text>
                  <AmountInput
                    value={refundAmount}
                    onChange={setRefundAmount}
                    currency={plan.currency}
                    locale={locale}
                    size={36}
                  />
                  <View style={styles.row}>
                    <Button
                      label={t('common.cancel')}
                      variant="ghost"
                      style={styles.flex}
                      onPress={() => setRefunding(false)}
                    />
                    <Button
                      label={t('installments.refundConfirm')}
                      style={styles.flex}
                      loading={busy}
                      disabled={!isOnline || refundAmount <= 0}
                      onPress={submitRefund}
                    />
                  </View>
                </View>
              ) : (
                <>
                  <Button
                    label={t('installments.close')}
                    variant="secondary"
                    disabled={!isOnline || busy || left === 0}
                    loading={busy}
                    onPress={confirmClose}
                  />
                  <Button
                    label={t('installments.refund')}
                    variant="outline"
                    disabled={!isOnline || busy || left === 0}
                    onPress={() => setRefunding(true)}
                  />
                  <Button
                    label={t('installments.cancelPlan')}
                    variant="ghostDanger"
                    disabled={!isOnline || busy}
                    onPress={confirmCancel}
                  />
                </>
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  actions: { gap: spacing.sm },
  refund: { borderRadius: radii.xl - 4, padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  centered: { textAlign: 'center' },
});
