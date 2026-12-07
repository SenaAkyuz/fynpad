import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { AmountInput } from '@/components/quick-add/AmountInput';
import { CategoryPicker } from '@/components/quick-add/CategoryPicker';
import { CurrencyRow } from '@/components/quick-add/CurrencyRow';
import { DateRow } from '@/components/quick-add/DateRow';
import { KindToggle } from '@/components/quick-add/KindToggle';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { useDeleteTransaction, useTransactions, useUpdateTransaction } from '@/hooks/useTransactions';
import { transactionEditSchema, type TransactionEditForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Transaction } from '@/types';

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

  const onSubmit = async (values: TransactionEditForm) => {
    const patch = {
      kind: values.kind,
      amount: values.amount,
      categoryId: values.categoryId,
      currency: values.currency,
      date: values.date,
      note: values.note?.trim() ? values.note.trim() : null,
    };

    // Çevrimdışı: mutation 'online' networkMode ile paused olur → mutateAsync resolve ETMEZ.
    // Fire-and-forget ile kuyruğa düşür, modal hemen kapansın; bağlantı gelince otomatik gönderilir.
    if (!isOnline) {
      updateTransaction.mutate({ id: transaction.id, patch });
      router.back();
      return;
    }

    try {
      await updateTransaction.mutateAsync({ id: transaction.id, patch });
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
          <Button
            label={t('common.save')}
            loading={isOnline && updateTransaction.isPending}
            disabled={!isValid || busy}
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

      <Controller
        control={control}
        name="amount"
        render={({ field: { value, onChange } }) => (
          <AmountInput value={value} onChange={onChange} currency={watch('currency')} locale={locale} />
        )}
      />

      <View style={styles.section}>
        <Text variant="labelMd">{t('quickAdd.category')}</Text>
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

      <ListGroup inset={46}>
        <Controller
          control={control}
          name="date"
          render={({ field: { value, onChange } }) => (
            <DateRow grouped value={value} onChange={onChange} locale={locale} />
          )}
        />
        <Controller
          control={control}
          name="currency"
          render={({ field: { value, onChange } }) => <CurrencyRow grouped value={value} onChange={onChange} />}
        />
        <Controller
          control={control}
          name="note"
          render={({ field: { value, onChange } }) => (
            <NoteInput inline value={value ?? ''} onChange={onChange} />
          )}
        />
      </ListGroup>

      {/* Recurring rule'dan üretilen işlemler edit edilebilir ama kullanıcı bilgilendirilir:
          düzenleme yalnızca bu kaydı etkiler, kuralı/gelecek tekrarları değiştirmez. */}
      {transaction.recurringRuleId ? (
        <View style={[styles.infoBanner, { backgroundColor: colors.surfaceContainerHigh }]}>
          <Icon name="repeat" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.infoText}>
            {t('transactionEdit.fromRecurring')}
          </Text>
        </View>
      ) : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  loading: { paddingVertical: spacing.xl, alignItems: 'center' },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
  },
  infoText: { flex: 1, fontSize: 14, lineHeight: 20 },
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
