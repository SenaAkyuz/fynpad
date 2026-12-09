import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AccountRow } from '@/components/accounts/AccountRow';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { CategoryPicker } from '@/components/quick-add/CategoryPicker';
import { CurrencyRow } from '@/components/quick-add/CurrencyRow';
import { DateRow } from '@/components/quick-add/DateRow';
import { KindToggle } from '@/components/quick-add/KindToggle';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useAccounts } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useDeleteTransaction, useTransactions, useUpdateTransaction } from '@/hooks/useTransactions';
import { transactionEditSchema, type TransactionEditForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Transaction } from '@/types';
import { useRouter } from '@/lib/navigation';

/**
 * İşlem düzenleme/silme modal'ı. Brief diğer tüm entity'ler için edit/delete istiyor;
 * transaction da tutarlılık + UX için aynı pattern. Quick Add component'lerini reuse eder
 * ama recurring toggle YOK (sadece create flow'una ait). Param: ?id (zorunlu, edit modu).
 */
export default function TransactionEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: transactions = [], isLoading } = useTransactions();
  const transaction = id ? transactions.find((tx) => tx.id === id) ?? null : null;

  // Cache henüz yüklenmediyse kısa spinner; gerçekten yoksa hata durumu.
  if (!transaction) {
    return <TransactionEditFallback loading={isLoading} />;
  }

  return <TransactionEditFormView transaction={transaction} />;
}

function TransactionEditFallback({ loading }: { loading: boolean }) {
  const { t } = useTranslation();
  return (
    <SheetScreen title={t('transactionEdit.title')} scroll={false} contentStyle={styles.fallback}>
      {loading ? <Spinner /> : <NotFound />}
    </SheetScreen>
  );
}

function NotFound() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={styles.notFound}>
      <View style={[styles.notFoundIcon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name="alert-triangle" size={26} color={colors.onSurface} strokeWidth={1.9} />
      </View>
      <Text variant="bodyMd" color="onSurfaceVariant" style={styles.notFoundText}>
        {t('transactionEdit.notFound')}
      </Text>
      <Button label={t('common.cancel')} variant="secondary" onPress={() => router.back()} />
    </View>
  );
}

function TransactionEditFormView({ transaction }: { transaction: Transaction }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);

  const { data: categories, isLoading: categoriesLoading } = useCategories();
  const updateTransaction = useUpdateTransaction();
  const deleteTransaction = useDeleteTransaction();
  const { data: accounts = [] } = useAccounts();
  // Arşivlenmiş olsa da işlemin mevcut hesabı listede kalır.
  const selectableAccounts = useMemo(
    () => accounts.filter((a) => !a.archivedAt || a.id === transaction.accountId),
    [accounts, transaction.accountId]
  );
  const [accountId, setAccountId] = useState<string | null>(transaction.accountId);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { isValid },
  } = useForm<TransactionEditForm>({
    resolver: zodResolver(transactionEditSchema),
    mode: 'onChange',
    defaultValues: {
      kind: transaction.kind,
      amount: transaction.amount,
      categoryId: transaction.categoryId,
      currency: transaction.currency,
      date: transaction.date,
      note: transaction.note ?? '',
    },
  });

  const kind = watch('kind');
  const amountValue = watch('amount');
  const categoryValue = watch('categoryId');
  const saveHint = !(amountValue > 0)
    ? t('common.saveHint.amount')
    : !categoryValue
      ? t('common.saveHint.category')
      : undefined;
  // Maket: grup ve bilgi şeridi beyaz sheet üstünde kâğıt (#F2F3F5) yüzeyde.
  const groupBg = colors.background;

  const onSubmit = async (values: TransactionEditForm) => {
    const patch = {
      kind: values.kind,
      amount: values.amount,
      categoryId: values.categoryId,
      currency: values.currency,
      date: values.date,
      note: values.note?.trim() ? values.note.trim() : null,
    };
    // Hesap yalnızca kullanıcı değiştirdiyse ve para birimiyle uyumluysa gönderilir. Para birimi
    // değişip hesap seçilmediyse DB, işlemi yeni para biriminin varsayılan hesabına taşır.
    const chosen = accounts.find((a) => a.id === accountId);
    const accountPatch =
      chosen && chosen.currency === values.currency && chosen.id !== transaction.accountId
        ? { accountId: chosen.id }
        : {};
    const fullPatch = { ...patch, ...accountPatch };

    // Çevrimdışı: mutation 'online' networkMode ile paused olur → mutateAsync resolve ETMEZ.
    // Fire-and-forget ile kuyruğa düşür, modal hemen kapansın; bağlantı gelince otomatik gönderilir.
    if (!isOnline) {
      updateTransaction.mutate({ id: transaction.id, patch: fullPatch });
      router.back();
      return;
    }

    try {
      await updateTransaction.mutateAsync({ id: transaction.id, patch: fullPatch });
      router.back();
    } catch {
      Alert.alert(t('errors.transaction.updateFailed'));
    }
  };

  const onDelete = () => {
    Alert.alert(t('transactionEdit.deleteConfirmTitle'), t('transactionEdit.deleteConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          // Offline: paused olur → fire-and-forget + modal'ı manuel kapat.
          if (!isOnline) {
            deleteTransaction.mutate(transaction.id);
            router.back();
            return;
          }
          deleteTransaction
            .mutateAsync(transaction.id)
            .then(() => router.back())
            .catch(() => Alert.alert(t('errors.transaction.deleteFailed')));
        },
      },
    ]);
  };

  const busy = updateTransaction.isPending || deleteTransaction.isPending;

  return (
    <SheetScreen
      title={t('transactionEdit.title')}
      onClose={() => router.back()}
      footer={
        <>
          <SubmitButton
            label={t('common.save')}
            loading={isOnline && updateTransaction.isPending}
            disabled={!isValid || busy}
            disabledHint={busy ? undefined : saveHint}
            onPress={handleSubmit(onSubmit)}
          />
          <Button
            label={t('transactionEdit.delete')}
            variant="ghostDanger"
            loading={deleteTransaction.isPending}
            disabled={busy}
            onPress={onDelete}
          />
          {!isOnline ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
              {t('common.offlineSavedSyncLater')}
            </Text>
          ) : null}
        </>
      }
    >
      {/* Maket: Gider/Gelir segmenti (seçili mürekkep hap) + altında ortalanmış büyük tutar. */}
      <Controller
        control={control}
        name="kind"
        render={({ field: { value, onChange } }) => (
          <KindToggle
            value={value}
            onChange={(next) => {
              onChange(next);
              // kind değişince kategori seçimi sıfırlanır (liste kind'a göre filtreli).
              setValue('categoryId', '', { shouldValidate: true });
            }}
          />
        )}
      />

      <View style={styles.amountBlock}>
        <Controller
          control={control}
          name="amount"
          render={({ field: { value, onChange } }) => (
            <AmountInput value={value} onChange={onChange} currency={watch('currency')} locale={locale} size={56} />
          )}
        />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>{t('quickAdd.category')}</Text>
        {categoriesLoading || !categories ? (
          <View style={styles.loading}>
            <Spinner />
          </View>
        ) : (
          <Controller
            control={control}
            name="categoryId"
            render={({ field: { value, onChange } }) => (
              <CategoryPicker
                categories={categories}
                kind={kind}
                value={value}
                onChange={onChange}
                onAddPress={() => undefined}
              />
            )}
          />
        )}
      </View>

      {/* Tarih / para birimi / not: tek dolgulu grup, satırlar arası ince çizgi (ikon hizasından). */}
      <View style={[styles.group, { backgroundColor: groupBg }]}>
        <Controller
          control={control}
          name="date"
          render={({ field: { value, onChange } }) => (
            <DateRow grouped value={value} onChange={onChange} locale={locale} />
          )}
        />
        <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
        <Controller
          control={control}
          name="currency"
          render={({ field: { value, onChange } }) => <CurrencyRow grouped value={value} onChange={onChange} />}
        />
        {selectableAccounts.length > 1 ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            <AccountRow
              accounts={selectableAccounts}
              value={
                selectableAccounts.find((a) => a.id === accountId)?.currency === watch('currency')
                  ? accountId
                  : null
              }
              fallback={
                selectableAccounts.find((a) => a.isDefault && a.currency === watch('currency')) ?? null
              }
              onChange={(a) => {
                setAccountId(a.id);
                setValue('currency', a.currency, { shouldValidate: true });
              }}
            />
          </>
        ) : null}
        <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
        <Controller
          control={control}
          name="note"
          render={({ field: { value, onChange } }) => (
            <NoteInput inline value={value ?? ''} onChange={onChange} />
          )}
        />
      </View>

      {/* Recurring rule'dan üretilen işlemler edit edilebilir ama kullanıcı bilgilendirilir:
          düzenleme yalnızca bu kaydı etkiler, kuralı/gelecek tekrarları değiştirmez. */}
      {transaction.recurringRuleId ? (
        <View style={[styles.infoBanner, { backgroundColor: groupBg }]}>
          <Icon name="repeat" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
          <Text style={[styles.infoText, { color: colors.onSurfaceVariant }]}>
            {t('transactionEdit.fromRecurring')}
          </Text>
        </View>
      ) : null}
    </SheetScreen>
  );
}

/** Grup satırı ayırıcısı: satır iç boşluğu (16) + ikon (18) + boşluk (12) — maketteki 46. */
const GROUP_INSET = spacing.lg + 18 + spacing.md;

const styles = StyleSheet.create({
  amountBlock: { alignItems: 'center', paddingTop: 6 },
  sectionTitle: { fontFamily: 'Geist_500Medium', fontWeight: '500', fontSize: 14, lineHeight: 20 },
  section: { gap: spacing.md },
  loading: { paddingVertical: spacing.xl, alignItems: 'center' },
  group: { borderRadius: 18, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: GROUP_INSET },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    borderRadius: 16,
  },
  infoText: { flex: 1, fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 14, lineHeight: 20 },
  centered: { textAlign: 'center' },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  notFound: {
    alignItems: 'center',
    gap: spacing.lg,
    alignSelf: 'stretch',
  },
  notFoundIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundText: { textAlign: 'center', lineHeight: 22 },
});
