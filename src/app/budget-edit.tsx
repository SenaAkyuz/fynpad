import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { CurrencyChip } from '@/components/quick-add/CurrencyChip';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Chip } from '@/components/ui/Chip';
import { InfoButton } from '@/components/ui/InfoButton';
import { Screen } from '@/components/ui/Screen';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBudgets, useDeleteBudget, useUpsertBudget } from '@/hooks/useBudgets';
import { useCategories } from '@/hooks/useCategories';
import { useTransactions } from '@/hooks/useTransactions';
import { computeBudgetStatus, paceWarning, startOfMonthISO } from '@/lib/budgets';
import { categoryLabel } from '@/lib/categories';
import { SUPPORTED_CURRENCIES } from '@/lib/currencies';
import { formatCurrency, formatCurrencyWhole } from '@/lib/format';
import { budgetSchema, type BudgetForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, CategoryBudget, Currency } from '@/types';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';
import { appAlert } from '@/lib/appAlert';

/** Hızlı limit önerileri (tutar alanıyla aynı setValue'yu çağırır). */
const PRESETS = [1000, 2500, 5000, 10000];

export default function BudgetEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: budgets = [], isLoading } = useBudgets();
  const editing = id ? budgets.find((b) => b.id === id) ?? null : null;

  // Edit modunda bütçe henüz cache'te yoksa kısa spinner.
  if (id && !editing && isLoading) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }

  return <BudgetEditForm editing={editing} />;
}

function BudgetEditForm({ editing }: { editing: CategoryBudget | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);

  const mainCurrency = useMainCurrency();
  const { currency: currencyParam } = useLocalSearchParams<{ currency?: string }>();
  const { data: categories = [] } = useCategories();
  const { data: budgets = [] } = useBudgets();
  // Tek canonical işlem listesinden `select` ile türetilir (analytics ile aynı cache) → ek istek yok.
  // Her render'da hesaplanır: memo'lansaydı ay dönümünde geçen ay takılı kalırdı.
  const monthFrom = startOfMonthISO();
  const { data: monthTransactions = [] } = useTransactions({ from: monthFrom });

  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const upsertBudget = useUpsertBudget();
  const deleteBudget = useDeleteBudget();

  // Sadece expense kategoriler; create modunda zaten bütçesi olanları çıkar.
  const budgetedIds = new Set(budgets.map((b) => b.categoryId));
  const expenseCategories = categories.filter((c) => c.kind === 'expense');
  const availableCategories = editing
    ? expenseCategories.filter((c) => c.id === editing.categoryId)
    : expenseCategories.filter((c) => !budgetedIds.has(c.id));

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { isValid },
  } = useForm<BudgetForm>({
    resolver: zodResolver(budgetSchema),
    mode: 'onChange',
    defaultValues: editing
      ? { categoryId: editing.categoryId, amount: editing.amount, currency: editing.currency }
      : {
          categoryId: '',
          amount: 0,
          // Analizde seçili para biriminden açılırsa yeni bütçe o para biriminde başlar.
          currency: (SUPPORTED_CURRENCIES as readonly string[]).includes(currencyParam ?? '')
            ? (currencyParam as Currency)
            : mainCurrency,
        },
  });

  const categoryId = watch('categoryId');
  const amount = watch('amount');
  const currency = watch('currency');
  const busy = upsertBudget.isPending || deleteBudget.isPending;
  const saveHint = !categoryId
    ? t('common.saveHint.category')
    : !(amount > 0)
      ? t('common.saveHint.amount')
      : undefined;

  // Hazır tutar: yalnızca form değerini günceller. AmountInput dış değer değişimini kendi
  // metnine yansıtır (yeniden mount YOK → tek tutar metni çizilir, klavye odağı korunur).
  const applyPreset = (value: number) => {
    setValue('amount', value, { shouldValidate: true });
  };

  const selectedCategory = categories.find((c) => c.id === categoryId) ?? null;
  const status = selectedCategory
    ? computeBudgetStatus(
        { ...(editing ?? {}), categoryId, amount, currency } as CategoryBudget,
        monthTransactions
      )
    : null;

  const onSubmit = async (values: BudgetForm) => {
    const input = {
      categoryId: values.categoryId,
      amount: values.amount,
      currency: values.currency,
    };

    // Çevrimdışı: 'online' networkMode ile mutation paused olur (resolve etmez) → await etme,
    // fire-and-forget ile kuyruğa düşür, modal hemen kapansın.
    if (!isOnline) {
      upsertBudget.mutate(input);
      router.back();
      return;
    }

    try {
      await upsertBudget.mutateAsync(input);
      router.back();
    } catch {
      appAlert(t(editing ? 'errors.budget.updateFailed' : 'errors.budget.createFailed'));
    }
  };

  const onDelete = () => {
    if (!editing) return;
    appAlert(
      t('analytics.budgetEdit.deleteConfirmTitle'),
      t('analytics.budgetEdit.deleteConfirmMessage'),
      [
        { text: t('analytics.budgetEdit.deleteCancel'), style: 'cancel' },
        {
          text: t('analytics.budgetEdit.deleteConfirmAction'),
          style: 'destructive',
          onPress: () => {
            // Offline: paused olur, onSuccess/onError tetiklenmez → modal'ı manuel kapat.
            if (!isOnline) {
              deleteBudget.mutate(editing.id);
              router.back();
              return;
            }
            deleteBudget.mutate(editing.id, {
              onSuccess: () => router.back(),
              onError: () => appAlert(t('errors.budget.deleteFailed')),
            });
          },
        },
      ]
    );
  };

  const percent = status ? Math.round(status.percent) : 0;
  const fillWidth = status ? Math.min(100, Math.max(0, status.percent)) : 0;

  return (
    <SheetScreen
      title={t(editing ? 'analytics.budgetEdit.editTitle' : 'analytics.budgetEdit.createTitle')}
      footer={
        <>
          <SubmitButton
            label={t('analytics.budgetEdit.save')}
            loading={upsertBudget.isPending}
            disabled={!isValid || busy}
            disabledHint={busy ? undefined : saveHint}
            onPress={handleSubmit(onSubmit)}
          />
          {editing ? (
            <Button
              label={t('analytics.budgetEdit.delete')}
              variant="ghostDanger"
              loading={deleteBudget.isPending}
              disabled={busy}
              onPress={onDelete}
            />
          ) : null}
        </>
      }
    >
      {/* Tutar en üstte, Yeni işlem ekranıyla aynı düzen: ortalı büyük tutar, altında kompakt para
          birimi hapı (ortak aranabilir seçici), sonra tek satır hazır tutarlar. Eskiden hazır tutarlar
          ve para birimleri iki eş görünümlü çip satırıydı; hangisinin ne olduğu karışıyordu. */}
      <View style={styles.amountBlock}>
        <View style={styles.amountLabel}>
          <Text variant="labelMd" color="onSurfaceVariant" style={styles.regular}>
            {t('analytics.budgetEdit.amountLabel')}
          </Text>
          <InfoButton
            title={t('analytics.budgetEdit.amountLabel')}
            body={t('analytics.budgetEdit.amountInfo')}
            size={14}
          />
        </View>
        <Controller
          control={control}
          name="amount"
          render={({ field: { value, onChange } }) => (
            <AmountInput value={value} onChange={onChange} currency={currency} locale={locale} size={56} />
          )}
        />
        <CurrencyChip
          value={currency}
          label={t('analytics.budgetEdit.currencyLabel')}
          onPress={() => setShowCurrencyPicker(true)}
        />
        <View style={styles.presetRow}>
          {PRESETS.map((p) => (
            <Chip
              key={p}
              tone="filled"
              label={formatCurrency(p, currency, locale).replace(/[.,]00(?=\D*$)/, '')}
              selected={amount === p}
              onPress={() => applyPreset(p)}
            />
          ))}
        </View>
      </View>

      {/* Kategori (sadece expense) — 4 sütun ikon grid */}
      <View style={styles.section}>
        <Text variant="labelMd" accessibilityRole="header">
          {t('analytics.budgetEdit.categoryLabel')}
        </Text>
        {availableCategories.length === 0 ? (
          <Text variant="bodyMd" color="onSurfaceVariant">
            {t('analytics.budgetEdit.noCategories')}
          </Text>
        ) : (
          <View style={styles.grid} accessibilityRole="radiogroup">
            {availableCategories.map((c) => (
              <CategoryTile
                key={c.id}
                category={c}
                label={categoryLabel(c, t)}
                active={c.id === categoryId}
                locked={!!editing}
                onPress={() => setValue('categoryId', c.id, { shouldValidate: true })}
              />
            ))}
          </View>
        )}
      </View>

      {/* Önizleme: "<Kategori>, bu ay" + bu ayki harcama ve ince ilerleme çizgisi; ayrı kart yok.
          Kategori seçilmeden gösterecek bir şey yok → çizilmez. */}
      {selectedCategory ? (
        <View style={[styles.preview, { borderTopColor: colors.outlineVariant }]}>
          <View style={styles.previewHead}>
            <Text variant="bodyMd" numberOfLines={1} style={[styles.previewTitle, { color: colors.onSurface }]}>
              {t('analytics.budgetEdit.previewTitle', {
                category: categoryLabel(selectedCategory, t),
                defaultValue: '{{category}}, bu ay',
              })}
            </Text>
            <AmountText
              amount={status ? status.spent : 0}
              currency={currency}
              locale={locale}
              size={15}
              color={colors.onSurface}
              dimColor={colors.onSurfaceVariant}
            />
          </View>
          {/* Limit girilmeden dolacak bir çizgi yok → boş çubuk çizilmez. */}
          {amount > 0 ? (
            <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${fillWidth}%`,
                    backgroundColor: status?.isOver ? colors.error : colors.onSurface,
                  },
                ]}
              />
            </View>
          ) : null}
          {/* Limit girilmeden yüzde ve kalan anlamsız → satır yok. */}
          {amount > 0 ? (
            <View style={styles.previewMeta}>
              {/* "%0 kullanıldı" gürültü: yüzde yalnız harcama varken. */}
              {percent > 0 ? (
                <Text variant="labelSm" style={[styles.previewMetaText, { color: colors.onSurfaceVariant }]}>
                  {t('analytics.budgetEdit.previewUsed', { percent, defaultValue: '%{{percent}} kullanıldı' })}
                </Text>
              ) : null}
              {status ? (
                <Text
                  variant="labelSm"
                  style={[styles.previewRemaining, { color: status.isOver ? colors.error : colors.onSurface }]}
                >
                  {status.isOver
                    ? t('analytics.budgetItem.overBy', { amount: formatCurrency(status.overAmount, currency, locale) })
                    : t('analytics.budgetItem.remaining', { amount: formatCurrency(status.remaining, currency, locale) })}
                </Text>
              ) : null}
            </View>
          ) : null}
          {status && amount > 0 && paceWarning(status) !== null ? (
            <Text variant="labelSm" style={{ color: colors.tertiary }}>
              {t('analytics.budgetItem.pace', {
                amount: formatCurrencyWhole(paceWarning(status) ?? 0, currency, locale),
              })}
            </Text>
          ) : null}
        </View>
      ) : null}

      <CurrencyPicker
        visible={showCurrencyPicker}
        title={t('analytics.budgetEdit.currencyLabel')}
        value={currency}
        onSelect={(next) => setValue('currency', next, { shouldValidate: true })}
        onClose={() => setShowCurrencyPicker(false)}
      />
    </SheetScreen>
  );
}

function CategoryTile({
  category,
  label,
  active,
  locked,
  onPress,
}: {
  category: Category;
  label: string;
  active: boolean;
  locked: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable scaleTo={PRESS_SCALE.icon}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: active, disabled: locked }}
      disabled={locked}
      onPress={onPress}
      style={({ pressed }) => [styles.tileCell, pressed && styles.pressed]}
    >
      <CategoryIcon category={category} size={52} selected={active} />
      <Text
        variant="labelSm"
        color={active ? 'onSurface' : 'onSurfaceVariant'}
        numberOfLines={1}
        style={[styles.tileLabel, active && styles.tileLabelActive]}
      >
        {label}
      </Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  regular: { fontFamily: 'Geist_400Regular', fontWeight: '400' },
  amountLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
  },
  tileCell: {
    width: '25%',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: 2,
  },
  tileLabel: { textAlign: 'center' },
  tileLabelActive: { fontFamily: 'Geist_600SemiBold', fontWeight: '600' },
  amountBlock: {
    alignItems: 'center',
    gap: spacing.md,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  preview: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  previewMetaText: {
    flexShrink: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
  },
  previewTitle: {
    flex: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
  },
  track: {
    height: 8,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  previewMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  previewRemaining: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 18,
  },
  pressed: { opacity: 0.8 },
});
