import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AccountRow } from '@/components/accounts/AccountRow';
import { PaperGroup } from '@/components/forms/PaperGroup';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { DateRow } from '@/components/quick-add/DateRow';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { InfoButton } from '@/components/ui/InfoButton';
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
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Account, Transfer } from '@/types/account';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';

/**
 * Transfer oluÅŸtur / dÃ¼zenle / sil. `?id=` ile dÃ¼zenleme. Kart Ã¶demesi iÃ§in
 * `?toAccountId=&amount=` ile hedef hesap ve tutar Ã¶nceden doldurulur.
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

  // DÃ¼zenlemede arÅŸivlenmiÅŸ uÃ§ hesaplar da seÃ§enek listesinde kalÄ±r (geÃ§miÅŸ bozulmasÄ±n).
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
      // Kart Ã¶demesi: aynÄ± para biriminde kart olmayan (tercihen varsayÄ±lan) hesaptan.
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
  // Form Ã¶mrÃ¼ boyunca sabit istemci kimliÄŸi â†’ Ã§ift dokunma / Ã§evrimdÄ±ÅŸÄ± tekrar tek transfer.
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
    // AynÄ± hesabÄ± iki uca koymak yerine uÃ§larÄ± yer deÄŸiÅŸtir.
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
      {/* Tek akÄ±ÅŸ: gÃ¶nderen hesap ve gÃ¶nderilen tutar â†’ yÃ¶n oku â†’ alan hesap ve alÄ±nan tutar. */}
      <View style={[styles.flowGroup, { backgroundColor: colors.background }]}>
        <AccountRow
          accounts={accounts}
          value={fromId}
          onChange={pickFrom}
          label={t('transfer.from')}
        />
        <View style={styles.amountBlock}>
          <AmountInput
            value={amount}
            onChange={setAmount}
            currency={from.currency}
            locale={locale}
            size={48}
          />
          {/* "Gelir/gider sayÄ±lmaz" bilgisi (i) iÃ§inde; tutarÄ±n simetrisi bozulmasÄ±n diye kenarda. */}
          <View style={styles.amountInfo} pointerEvents="box-none">
            <InfoButton title={t('transfer.notCountedTitle')} body={t('transfer.notCounted')} size={16} />
          </View>
        </View>

        <View style={styles.flow} accessible={false} importantForAccessibility="no-hide-descendants">
          <View style={[styles.flowLine, { backgroundColor: colors.outlineVariant }]} />
          <View
            style={[
              styles.flowArrow,
              { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.outlineVariant },
            ]}
          >
            <Icon name="arrow-down-line" size={16} color={colors.onSurface} strokeWidth={2} />
          </View>
        </View>

        <AccountRow accounts={accounts} value={toId} onChange={pickTo} label={t('transfer.to')} />
        {crossCurrency ? (
          <View style={styles.receivedBlock}>
            <AmountInput
              value={received}
              onChange={setReceived}
              currency={to.currency}
              locale={locale}
              size={36}
            />
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
              {rate
                ? `${t('transfer.receivedAmount', { currency: to.currency })} Â· ${t('transfer.rate', { from: from.currency, rate, to: to.currency })}`
                : t('transfer.receivedAmount', { currency: to.currency })}
            </Text>
          </View>
        ) : null}
      </View>

      <PaperGroup>
        <DateRow grouped value={date} onChange={setDate} locale={locale} />
        <NoteInput inline value={note} onChange={setNote} />
      </PaperGroup>
    </SheetScreen>
  );
}

/** Quick Add'deki kÃ¢ÄŸÄ±t grup ile aynÄ±: satÄ±rlar arasÄ± ince Ã§izgi ikon hizasÄ±ndan. */
const styles = StyleSheet.create({
  centered: { textAlign: 'center' },
  // Yatay boÅŸluk (i) ile uzun tutarÄ±n Ã§akÄ±ÅŸmasÄ±nÄ± Ã¶nler; tutar zaten sÄ±ÄŸacak kadar kÃ¼Ã§Ã¼lÃ¼r.
  flowGroup: { borderRadius: 18, overflow: 'hidden' },
  amountBlock: { alignItems: 'center', paddingBottom: spacing.sm, paddingHorizontal: 44 },
  amountInfo: { position: 'absolute', top: 0, bottom: spacing.sm, right: spacing.sm, justifyContent: 'center' },
  // GÃ¶nderen ile alan arasÄ±ndaki Ã§izgi ve ortadaki yÃ¶n oku.
  flow: { height: 32, alignItems: 'center', justifyContent: 'center' },
  flowLine: { position: 'absolute', left: 0, right: 0, top: 15.5, height: 1 },
  flowArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receivedBlock: { alignItems: 'center', gap: 2, paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
});
