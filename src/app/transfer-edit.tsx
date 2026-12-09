import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { Children, Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AccountRow } from '@/components/accounts/AccountRow';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { DateRow } from '@/components/quick-add/DateRow';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import {
  useAccountBalances,
  useCreateTransfer,
  useDeleteTransfer,
  useUpdateTransfer,
} from '@/hooks/useAccounts';
import { toISODate } from '@/lib/format';
import { toCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Account, Transfer } from '@/types/account';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';

/**
 * Transfer oluştur / düzenle / sil. `?id=` ile düzenleme. Kart ödemesi için
 * `?toAccountId=&amount=` ile hedef hesap ve tutar önceden doldurulur.
 */
export default function TransferEditScreen() {
  const { id, toAccountId, amount } = useLocalSearchParams<{
    id?: string;
    toAccountId?: string;
    amount?: string;
  }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { accounts, transfers, isLoading } = useAccountBalances();
  const editing = id ? (transfers.find((tr) => tr.id === id) ?? null) : null;

  if (isLoading && accounts.length === 0) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }
  if (id && !editing) {
    return (
      <SheetScreen title={t('transfer.editTitle')} onClose={() => router.back()}>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
          {t('transfer.notFound')}
        </Text>
      </SheetScreen>
    );
  }

  // Düzenlemede arşivlenmiş uç hesaplar da seçenek listesinde kalır (geçmiş bozulmasın).
  const selectable = accounts.filter(
    (a) => !a.archivedAt || a.id === editing?.fromAccountId || a.id === editing?.toAccountId
  );
  if (selectable.length < 2) {
    return (
      <SheetScreen title={t('transfer.title')} onClose={() => router.back()}>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
          {t('transfer.needTwoAccounts')}
        </Text>
        <Button
          label={t('transfer.addAccount')}
          variant="secondary"
          icon="plus"
          onPress={() => {
            router.switchTo('/account-edit');
          }}
        />
      </SheetScreen>
    );
  }
  const prefillTo = !editing ? selectable.find((a) => a.id === toAccountId) : undefined;
  const prefillAmount = Number(amount);
  return (
    <TransferForm
      accounts={selectable}
      editing={editing}
      prefillTo={prefillTo}
      prefillAmount={Number.isFinite(prefillAmount) && prefillAmount > 0 ? prefillAmount : 0}
    />
  );
}

function TransferForm({
  accounts,
  editing,
  prefillTo,
  prefillAmount = 0,
}: {
  accounts: Account[];
  editing: Transfer | null;
  prefillTo?: Account;
  prefillAmount?: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const mainCurrency = useMainCurrency();

  const createTransfer = useCreateTransfer();
  const updateTransfer = useUpdateTransfer();
  const deleteTransfer = useDeleteTransfer();

  const initialFrom = useMemo(() => {
    if (editing) return editing.fromAccountId;
    if (prefillTo) {
      // Kart ödemesi: aynı para biriminde kart olmayan (tercihen varsayılan) hesaptan.
      const candidates = accounts.filter(
        (a) => a.id !== prefillTo.id && a.currency === prefillTo.currency && a.type !== 'credit_card'
      );
      const pick = candidates.find((a) => a.isDefault) ?? candidates[0];
      if (pick) return pick.id;
    }
    return (
      accounts.find((a) => a.isDefault && a.currency === mainCurrency)?.id ??
      accounts[0].id
    );
  }, [accounts, editing, prefillTo, mainCurrency]);

  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(
    editing?.toAccountId ??
      (prefillTo && prefillTo.id !== initialFrom ? prefillTo.id : undefined) ??
      accounts.find((a) => a.id !== initialFrom)!.id
  );
  const [amount, setAmount] = useState(editing?.fromAmount ?? prefillAmount);
  const [received, setReceived] = useState(editing?.toAmount ?? 0);
  const [date, setDate] = useState(editing?.date ?? toISODate(new Date()));
  const [note, setNote] = useState(editing?.note ?? '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // Form ömrü boyunca sabit istemci kimliği → çift dokunma / çevrimdışı tekrar tek transfer.
  const [newId] = useState(() => Crypto.randomUUID());

  const from = accounts.find((a) => a.id === fromId)!;
  const to = accounts.find((a) => a.id === toId)!;
  const crossCurrency = from.currency !== to.currency;
  const toAmount = crossCurrency ? received : amount;
  const same = fromId === toId;
  const valid = !same && toCents(amount) > 0 && toCents(toAmount) > 0;
  const saveHint = same
    ? t('common.saveHint.accounts')
    : toCents(amount) <= 0 || toCents(toAmount) <= 0
      ? t('common.saveHint.amount')
      : undefined;

  const rate =
    crossCurrency && amount > 0 && received > 0
      ? (toCents(received) / toCents(amount)).toLocaleString(locale === 'tr' ? 'tr-TR' : 'en-US', {
          maximumFractionDigits: 4,
        })
      : null;

  const busy = submitting || updateTransfer.isPending || deleteTransfer.isPending;

  const onSave = async () => {
    if (busy) return;
    if (same) return setError(t('transfer.sameAccount'));
    if (!valid) return;
    setError('');
    setSubmitting(true);
    const fields = {
      fromAccountId: fromId,
      toAccountId: toId,
      fromAmount: amount,
      toAmount,
      date,
      note: note.trim() || null,
    };
    const run = () =>
      editing
        ? updateTransfer.mutateAsync({ id: editing.id, patch: fields })
        : createTransfer.mutateAsync({ id: newId, ...fields });

    if (!isOnline) {
      void run();
      router.back();
      return;
    }
    try {
      await run();
      router.back();
    } catch {
      setError(t('transfer.saveFailed'));
      setSubmitting(false);
    }
  };

  const onDelete = () => {
    if (!editing) return;
    Alert.alert(t('transfer.deleteConfirmTitle'), t('transfer.deleteConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          if (!isOnline) {
            deleteTransfer.mutate(editing.id);
            router.back();
            return;
          }
          deleteTransfer
            .mutateAsync(editing.id)
            .then(() => router.back())
            .catch(() => Alert.alert(t('transfer.deleteFailed')));
        },
      },
    ]);
  };

  const pickFrom = (a: Account) => {
    // Aynı hesabı iki uca koymak yerine uçları yer değiştir.
    if (a.id === toId) setToId(fromId);
    setFromId(a.id);
  };
  const pickTo = (a: Account) => {
    if (a.id === fromId) setFromId(toId);
    setToId(a.id);
  };

  return (
    <SheetScreen
      title={t(editing ? 'transfer.editTitle' : 'transfer.title')}
      onClose={() => router.back()}
      footer={
        <>
          {error ? (
            <Text variant="bodyMd" color="error" style={styles.centered}>
              {error}
            </Text>
          ) : null}
          <SubmitButton
            label={t('transfer.save')}
            loading={isOnline && (createTransfer.isPending || updateTransfer.isPending)}
            disabled={!valid || busy}
            disabledHint={busy ? undefined : saveHint}
            onPress={() => void onSave()}
          />
          {editing ? (
            <Button
              label={t('transfer.delete')}
              variant="ghostDanger"
              loading={deleteTransfer.isPending}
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
      <View style={styles.amountBlock}>
        <AmountInput
          value={amount}
          onChange={setAmount}
          currency={from.currency}
          locale={locale}
          size={56}
        />
      </View>

      <Group>
        <AccountRow
          accounts={accounts}
          value={fromId}
          onChange={pickFrom}
          label={t('transfer.from')}
        />
        <AccountRow accounts={accounts} value={toId} onChange={pickTo} label={t('transfer.to')} />
      </Group>

      {crossCurrency ? (
        <View style={[styles.received, { backgroundColor: colors.background }]}>
          <Text variant="labelMd" color="onSurfaceVariant">
            {t('transfer.receivedAmount', { currency: to.currency })}
          </Text>
          <AmountInput
            value={received}
            onChange={setReceived}
            currency={to.currency}
            locale={locale}
            size={36}
          />
          {rate ? (
            <Text variant="labelSm" color="onSurfaceVariant">
              {t('transfer.rate', { from: from.currency, rate, to: to.currency })}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Group>
        <DateRow grouped value={date} onChange={setDate} locale={locale} />
        <NoteInput inline value={note} onChange={setNote} />
      </Group>

      <View style={[styles.info, { backgroundColor: colors.background }]}>
        <Icon name="info" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.infoText}>
          {t('transfer.notCounted')}
        </Text>
      </View>
    </SheetScreen>
  );
}

/** Quick Add'deki kâğıt grup ile aynı: satırlar arası ince çizgi ikon hizasından. */
function Group({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, { backgroundColor: colors.background }]}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
          ) : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { textAlign: 'center' },
  amountBlock: { alignItems: 'center', paddingTop: 6 },
  group: { borderRadius: 18, overflow: 'hidden' },
  divider: { height: 1, marginLeft: spacing.lg + 18 + spacing.md },
  received: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.xl,
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 18,
  },
  infoText: { flex: 1, fontSize: 14, lineHeight: 20 },
});
