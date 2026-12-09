import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { OtherCurrencyPicker, currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { OptionalAccountRow } from '@/components/accounts/OptionalAccountRow';
import { PaperGroup } from '@/components/forms/PaperGroup';
import { ValueRow } from '@/components/planning/ValueRow';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { DateRow } from '@/components/quick-add/DateRow';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { useAccounts } from '@/hooks/useAccounts';
import {
  useAddDebtPayment,
  useCreateDebt,
  useDebtPayments,
  useDebts,
  useDeleteDebt,
  useDeleteDebtPayment,
  useUpdateDebt,
} from '@/hooks/useDebts';
import { paidByDebt } from '@/lib/debts';
import { formatCurrency, formatShortDate, fromISODate, toISODate } from '@/lib/format';
import { fromCents, toCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';
import type { Debt, DebtDirection, DebtPayment } from '@/types/debt';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';

/** Borç/alacak oluştur, düzenle; ödeme geçmişi ve kısmi ödeme. `?id=` ile düzenleme. */
export default function DebtEditScreen() {
  const { id, direction } = useLocalSearchParams<{ id?: string; direction?: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { data: debts = [], isLoading } = useDebts();
  const editing = id ? (debts.find((d) => d.id === id) ?? null) : null;

  if (id && !editing) {
    return isLoading ? (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    ) : (
      <SheetScreen title={t('debts.editTitle')} onClose={() => router.back()}>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
          {t('debts.notFound')}
        </Text>
      </SheetScreen>
    );
  }
  return (
    <DebtForm
      key={editing?.id ?? 'new'}
      editing={editing}
      initialDirection={direction === 'borrowed' ? 'borrowed' : 'lent'}
    />
  );
}

function DebtForm({
  editing,
  initialDirection,
}: {
  editing: Debt | null;
  initialDirection: DebtDirection;
}) {
  const [otherCurrencyOpen, setOtherCurrencyOpen] = useState(false);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const mainCurrency = useMainCurrency();
  const { data: accounts = [] } = useAccounts();
  const { data: allPayments = [] } = useDebtPayments();

  const createDebt = useCreateDebt();
  const updateDebt = useUpdateDebt();
  const deleteDebt = useDeleteDebt();

  const today = toISODate(new Date());
  const [direction, setDirection] = useState<DebtDirection>(editing?.direction ?? initialDirection);
  const [person, setPerson] = useState(editing?.personName ?? '');
  const [amount, setAmount] = useState(editing?.amount ?? 0);
  const [currency, setCurrency] = useState<Currency>(
    editing?.currency ?? mainCurrency
  );
  const pickCurrency = (c: Currency) => {
    setCurrency(c);
    // Hesap para birimi borcun para birimidir.
    if (accounts.find((a) => a.id === accountId)?.currency !== c) setAccountId(null);
  };
  const [accountId, setAccountId] = useState<string | null>(editing?.accountId ?? null);
  const [startDate, setStartDate] = useState(editing?.startDate ?? today);
  const [hasDue, setHasDue] = useState(!!editing?.dueDate);
  const [dueDate, setDueDate] = useState(
    editing?.dueDate ?? toISODate(addDays(fromISODate(today), 30))
  );
  const [note, setNote] = useState(editing?.note ?? '');
  const [error, setError] = useState('');
  const [newId] = useState(() => Crypto.randomUUID());

  const payments = useMemo(
    () => (editing ? allPayments.filter((p) => p.debtId === editing.id) : []),
    [allPayments, editing]
  );
  const paidCents = editing ? (paidByDebt(payments).get(editing.id) ?? 0) : 0;
  const currencyAccounts = accounts.filter(
    (a) => a.currency === currency && (!a.archivedAt || a.id === accountId)
  );
  const money = (c: number) => formatCurrency(fromCents(c), currency, locale);

  const busy = isOnline && (createDebt.isPending || updateDebt.isPending || deleteDebt.isPending);
  const valid =
    person.trim().length > 0 &&
    toCents(amount) > 0 &&
    toCents(amount) >= paidCents &&
    (!hasDue || dueDate >= startDate);
  // Kaydet pasifken belirgin neden: kişi adı ya da tutar eksik.
  const saveHint = !person.trim()
    ? t('common.saveHint.name')
    : toCents(amount) <= 0
      ? t('common.saveHint.amount')
      : undefined;

  const onSave = async () => {
    if (!valid || busy) return;
    setError('');
    const fields = {
      personName: person,
      amount,
      accountId,
      startDate,
      dueDate: hasDue ? dueDate : null,
      note,
    };
    const run = () =>
      editing
        ? updateDebt.mutateAsync({ id: editing.id, patch: fields })
        : createDebt.mutateAsync({ id: newId, direction, currency, ...fields });
    if (!isOnline) {
      void run();
      router.back();
      return;
    }
    try {
      await run();
      router.back();
    } catch {
      setError(t('debts.errors.saveFailed'));
    }
  };

  const onDelete = () => {
    if (!editing) return;
    Alert.alert(t('debts.deleteTitle'), t('debts.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          if (!isOnline) {
            deleteDebt.mutate(editing.id);
            router.back();
            return;
          }
          deleteDebt
            .mutateAsync(editing.id)
            .then(() => router.back())
            .catch(() => Alert.alert(t('debts.errors.deleteFailed')));
        },
      },
    ]);
  };

  return (
    <SheetScreen
      title={t(editing ? 'debts.editTitle' : 'debts.createTitle')}
      onClose={() => router.back()}
      footer={
        <>
          {error ? (
            <Text variant="bodyMd" color="error" style={styles.centered}>
              {error}
            </Text>
          ) : null}
          <SubmitButton
            label={t('debts.save')}
            loading={busy}
            disabled={!valid || busy}
            disabledHint={saveHint}
            onPress={() => void onSave()}
          />
          {editing ? (
            <Button
              label={t('debts.delete')}
              variant="ghostDanger"
              disabled={busy}
              onPress={onDelete}
            />
          ) : null}
          {!isOnline ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
              {t('common.offlineSavedSyncLater')}
            </Text>
          ) : null}
        </>
      }
    >
      {editing ? (
        <DebtStatus debt={editing} paidCents={paidCents} money={money} />
      ) : (
        <SegmentedControl
          surface="sheet"
          options={[
            { value: 'lent', label: t('debts.iLent') },
            { value: 'borrowed', label: t('debts.iBorrowed') },
          ]}
          value={direction}
          onChange={(v) => setDirection(v as DebtDirection)}
        />
      )}

      <TextInput
        label={t('debts.person')}
        placeholder={t('debts.personPlaceholder')}
        value={person}
        onChangeText={setPerson}
        maxLength={80}
        autoCapitalize="words"
      />

      <View style={[styles.amountCard, { backgroundColor: colors.background }]}>
        <Text variant="labelMd" color="onSurfaceVariant">
          {t('debts.amount')}
        </Text>
        <AmountInput
          value={amount}
          onChange={setAmount}
          currency={currency}
          locale={locale}
          size={44}
        />
        {editing && paidCents > 0 && toCents(amount) < paidCents ? (
          <Text variant="labelSm" color="error">
            {t('debts.errors.belowPaid', { amount: money(paidCents) })}
          </Text>
        ) : null}
      </View>

      {!editing ? (
        <View style={styles.chips} accessibilityRole="radiogroup">
          {currencyChoices(currency, mainCurrency).map((c) => (
            <Chip
              key={c}
              tone="filled"
              label={c}
              selected={currency === c}
              onPress={() => pickCurrency(c)}
            />
          ))}
          <Chip
            tone="filled"
            label={t('currencies.other')}
            onPress={() => setOtherCurrencyOpen(true)}
          />
          <OtherCurrencyPicker
            visible={otherCurrencyOpen}
            value={currency}
            onSelect={pickCurrency}
            onClose={() => setOtherCurrencyOpen(false)}
          />
        </View>
      ) : null}

      <PaperGroup>
        <OptionalAccountRow
          accounts={currencyAccounts}
          value={accountId}
          onChange={setAccountId}
          label={t(direction === 'lent' ? 'debts.fromAccount' : 'debts.toAccount')}
        />
        <DateRow
          grouped
          value={startDate}
          onChange={setStartDate}
          locale={locale}
          label={t('debts.startDate')}
        />
        <View style={styles.switchRow}>
          <Icon name="calendar" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
          <Text variant="labelMd" style={styles.switchLabel}>
            {t('debts.hasDue')}
          </Text>
          <Switch value={hasDue} onValueChange={setHasDue} accessibilityLabel={t('debts.hasDue')} />
        </View>
        {hasDue ? (
          <DateRow
            grouped
            value={dueDate}
            onChange={setDueDate}
            locale={locale}
            label={t('debts.dueDate')}
            minimumDate={startDate}
          />
        ) : null}
        <NoteInput inline value={note} onChange={setNote} />
      </PaperGroup>

      <View style={[styles.info, { backgroundColor: colors.background }]}>
        <Icon name="info" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.infoText}>
          {t('debts.notCounted')}
        </Text>
      </View>

      {editing ? (
        <PaymentsSection
          debt={editing}
          payments={payments}
          remainingCents={Math.max(0, toCents(editing.amount) - paidCents)}
          accounts={accounts.filter((a) => a.currency === editing.currency && !a.archivedAt)}
        />
      ) : null}
    </SheetScreen>
  );
}

function DebtStatus({
  debt,
  paidCents,
  money,
}: {
  debt: Debt;
  paidCents: number;
  money: (c: number) => string;
}) {
  const { t } = useTranslation();
  const remaining = Math.max(0, toCents(debt.amount) - paidCents);
  return (
    <ListGroup fill="paper">
      <ValueRow
        label={t(debt.direction === 'lent' ? 'debts.lentLabel' : 'debts.borrowedLabel')}
        value={money(toCents(debt.amount))}
      />
      <ValueRow
        label={t(debt.direction === 'lent' ? 'debts.collected' : 'debts.repaid')}
        value={money(paidCents)}
      />
      <ValueRow
        label={remaining === 0 ? t('debts.settled') : t('debts.remaining')}
        value={money(remaining)}
        emphasis
      />
    </ListGroup>
  );
}

function PaymentsSection({
  debt,
  payments,
  remainingCents,
  accounts,
}: {
  debt: Debt;
  payments: readonly DebtPayment[];
  remainingCents: number;
  accounts: Parameters<typeof OptionalAccountRow>[0]['accounts'];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const addPayment = useAddDebtPayment();
  const deletePayment = useDeleteDebtPayment();
  const lent = debt.direction === 'lent';

  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(toISODate(new Date()));
  const [accountId, setAccountId] = useState<string | null>(debt.accountId);
  const [paymentId, setPaymentId] = useState(() => Crypto.randomUUID());
  const [error, setError] = useState('');
  const money = (c: number) => formatCurrency(fromCents(c), debt.currency, locale);

  const cents = toCents(amount);
  const valid = cents > 0 && cents <= remainingCents && date >= debt.startDate;

  const save = async () => {
    if (!valid) {
      setError(cents > remainingCents ? t('debts.errors.overpay') : '');
      return;
    }
    setError('');
    const input = { id: paymentId, debtId: debt.id, amount, date, accountId };
    const reset = () => {
      setAdding(false);
      setAmount(0);
      setPaymentId(Crypto.randomUUID());
    };
    if (!isOnline) {
      void addPayment.mutateAsync(input);
      reset();
      return;
    }
    try {
      await addPayment.mutateAsync(input);
      reset();
    } catch (e) {
      setError(
        (e as { message?: string }).message === 'debt_overpayment'
          ? t('debts.errors.overpay')
          : t('debts.errors.paymentFailed')
      );
    }
  };

  const confirmDelete = (p: DebtPayment) =>
    Alert.alert(t('debts.deletePaymentTitle'), t('debts.deletePaymentMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => deletePayment.mutate(p.id),
      },
    ]);

  return (
    <View style={styles.section}>
      {payments.length > 0 ? (
        <ListGroup
          title={t(lent ? 'debts.collections' : 'debts.payments')}
          titleVariant="small"
          fill="paper"
        >
          {payments.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityHint={t('debts.deletePaymentTitle')}
              onLongPress={() => confirmDelete(p)}
              delayLongPress={350}
            >
              <ValueRow
                label={formatShortDate(p.date, locale)}
                hint={p.accountId ? t('debts.viaAccount') : t('debts.noAccount')}
                value={money(toCents(p.amount))}
              />
            </Pressable>
          ))}
        </ListGroup>
      ) : null}
      {payments.length > 0 ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.hint}>
          {t('debts.longPressHint')}
        </Text>
      ) : null}

      {remainingCents > 0 ? (
        adding ? (
          <View style={[styles.payCard, { backgroundColor: colors.background }]}>
            <Text variant="labelMd" color="onSurfaceVariant">
              {t(lent ? 'debts.addCollection' : 'debts.addPayment')}
            </Text>
            <AmountInput
              value={amount}
              onChange={setAmount}
              currency={debt.currency}
              locale={locale}
              size={36}
            />
            <Chip
              tone="filled"
              label={t('debts.payAll', { amount: money(remainingCents) })}
              selected={cents === remainingCents}
              onPress={() => setAmount(fromCents(remainingCents))}
              style={styles.allChip}
            />
            <PaperGroup>
              <DateRow
                grouped
                value={date}
                onChange={setDate}
                locale={locale}
                minimumDate={debt.startDate}
              />
              <OptionalAccountRow
                accounts={accounts}
                value={accountId}
                onChange={setAccountId}
                label={t(lent ? 'debts.toAccount' : 'debts.fromAccount')}
              />
            </PaperGroup>
            {error ? (
              <Text variant="labelSm" color="error">
                {error}
              </Text>
            ) : null}
            <View style={styles.row}>
              <Button
                label={t('common.cancel')}
                variant="ghost"
                style={styles.flex}
                onPress={() => setAdding(false)}
              />
              <Button
                label={t('debts.savePayment')}
                style={styles.flex}
                loading={isOnline && addPayment.isPending}
                disabled={!valid}
                onPress={() => void save()}
              />
            </View>
          </View>
        ) : (
          <Button
            label={t(lent ? 'debts.addCollection' : 'debts.addPayment')}
            icon="plus"
            variant="secondary"
            onPress={() => setAdding(true)}
          />
        )
      ) : null}
    </View>
  );
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

const styles = StyleSheet.create({
  centered: { textAlign: 'center' },
  amountCard: { borderRadius: radii.xl - 6, padding: spacing.lg, gap: spacing.sm },
  chips: { flexDirection: 'row', gap: spacing.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
  },
  switchLabel: { flex: 1, fontSize: 15 },
  info: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 18,
    alignItems: 'flex-start',
  },
  infoText: { flex: 1 },
  section: { gap: spacing.md },
  hint: { marginTop: -spacing.sm, paddingHorizontal: 4 },
  payCard: { borderRadius: 18, padding: spacing.lg, gap: spacing.md },
  allChip: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
