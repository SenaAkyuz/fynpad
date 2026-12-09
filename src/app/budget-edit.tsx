import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { OtherCurrencyPicker, currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useBudgets, useDeleteBudget, useUpsertBudget } from '@/hooks/useBudgets';
import { useCategories } from '@/hooks/useCategories';
import { useTransactions } from '@/hooks/useTransactions';
import { computeBudgetStatus, startOfMonthISO } from '@/lib/budgets';
import { categoryLabel } from '@/lib/categories';
import { formatCurrency } from '@/lib/format';
import { budgetSchema, type BudgetForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, CategoryBudget } from '@/types';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';

/** Hızlı limit önerileri (tutar alanıyla aynı setValue'yu çağırır). */
const PRESETS = [1000, 2500, 5000, 10000];
/** Mürekkep zemin üstünde gider tonu (maket #FF8A7E); önizleme kartı her iki temada koyu. */
const ON_INK_EXPENSE = '#FF8A7E';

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
  const [otherCurrencyOpen, setOtherCurrencyOpen] = useState(false);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);

  const mainCurrency = useMainCurrency();
  const { data: categories = [] } = useCategories();
  const { data: budgets = [] } = useBudgets();
  // Tek canonical işlem listesinden `select` ile türetilir (analytics ile aynı cache) → ek istek yok.
  // Her render'da hesaplanır: memo'lansaydı ay dönümünde geçen ay takılı kalırdı.
  const monthFrom = startOfMonthISO();
  const { data: monthTransactions = [] } = useTransactions({ from: monthFrom });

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
      : { categoryId: '', amount: 0, currency: mainCurrency },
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
      Alert.alert(t(editing ? 'errors.budget.updateFailed' : 'errors.budget.createFailed'));
    }
  };

  const onDelete = () => {
    if (!editing) return;
    Alert.alert(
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
              onError: () => Alert.alert(t('errors.budget.deleteFailed')),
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
      {/* Kategori (sadece expense) — 4 sütun ikon grid */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('analytics.budgetEdit.categoryLabel')}</Text>
        {availableCategories.length === 0 ? (
          <Text variant="bodyMd" color="onSurfaceVariant">
            {t('analytics.budgetEdit.noCategories')}
          </Text>
        ) : (
          <View style={styles.grid}>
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

      {/* Aylık limit + hazır tutarlar + para birimi */}
      <View style={[styles.amountCard, { backgroundColor: colors.background }]}>
        <Text variant="labelMd" color="onSurfaceVariant" style={styles.regular}>
          {t('analytics.budgetEdit.amountLabel')}
        </Text>
        <Controller
          control={control}
          name="amount"
          render={({ field: { value, onChange } }) => (
            <AmountInput value={value} onChange={onChange} currency={currency} locale={locale} size={56} />
          )}
        />
        <View style={styles.presetRow}>
          {PRESETS.map((p) => (
            <ChoicePill
              key={p}
              label={formatCurrency(p, currency, locale).replace(/[.,]00(?=\D*$)/, '')}
              selected={amount === p}
              onPress={() => applyPreset(p)}
            />
          ))}
        </View>
        <Controller
          control={control}
          name="currency"
          render={({ field: { value, onChange } }) => (
            <View
              style={styles.chipRow}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('analytics.budgetEdit.currencyLabel')}
            >
              {currencyChoices(value, mainCurrency).map((c) => (
                <ChoicePill key={c} label={c} selected={value === c} radio onPress={() => onChange(c)} />
              ))}
              <ChoicePill
                label={t('currencies.other')}
                selected={false}
                onPress={() => setOtherCurrencyOpen(true)}
              />
              <OtherCurrencyPicker
                visible={otherCurrencyOpen}
                value={value}
                onSelect={onChange}
                onClose={() => setOtherCurrencyOpen(false)}
              />
            </View>
          )}
        />
      </View>

      {/* Mürekkep önizleme: "<Kategori>, bu ay" + bu ayki harcama / limit */}
      <View style={[styles.preview, { backgroundColor: colors.hero }]}>
        <View style={styles.previewHead}>
          <View style={[styles.previewIcon, { backgroundColor: colors.accent }]}>
            <Icon
              name={((selectedCategory?.icon as IconName) ?? 'tag') as IconName}
              size={18}
              color={colors.onAccent}
              strokeWidth={1.9}
            />
          </View>
          <Text variant="bodyMd" numberOfLines={1} style={[styles.previewTitle, { color: colors.onHero }]}>
            {selectedCategory
              ? t('analytics.budgetEdit.previewTitle', {
                  category: categoryLabel(selectedCategory, t),
                  defaultValue: '{{category}}, bu ay',
                })
              : t('analytics.budgetEdit.categoryPlaceholder')}
          </Text>
          <AmountText
            amount={status ? status.spent : 0}
            currency={currency}
            locale={locale}
            size={15}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
          />
        </View>
        <View style={[styles.track, { backgroundColor: colors.heroContainer }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${fillWidth}%`,
                backgroundColor: status?.isOver ? ON_INK_EXPENSE : colors.accent,
              },
            ]}
          />
        </View>
        <View style={styles.previewMeta}>
          <Text variant="labelSm" style={[styles.previewMetaText, { color: colors.onHeroVariant }]}>
            {t('analytics.budgetEdit.previewUsed', { percent, defaultValue: '%{{percent}} kullanıldı' })}
          </Text>
          {status && amount > 0 ? (
            <Text
              variant="labelSm"
              style={[styles.previewRemaining, { color: status.isOver ? ON_INK_EXPENSE : colors.accent }]}
            >
              {status.isOver
                ? t('analytics.budgetItem.overBy', { amount: formatCurrency(status.overAmount, currency, locale) })
                : t('analytics.budgetItem.remaining', { amount: formatCurrency(status.remaining, currency, locale) })}
            </Text>
          ) : null}
        </View>
      </View>
    </SheetScreen>
  );
}

/** Hazır tutar / para birimi hapı (maket): seçili mürekkep dolgu + beyaz metin, diğerleri açık gri. */
function ChoicePill({
  label,
  selected,
  radio = false,
  onPress,
}: {
  label: string;
  selected: boolean;
  radio?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityLabel={label}
      accessibilityState={radio ? { checked: selected, selected } : { selected }}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: selected ? colors.accent : colors.surfaceContainer },
        pressed && styles.pressed,
      ]}
    >
      <Text
        variant="labelMd"
        numberOfLines={1}
        style={{ color: selected ? colors.onAccent : colors.onSurface }}
      >
        {label}
      </Text>
    </Pressable>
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled: locked }}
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  regular: { fontFamily: 'Geist_400Regular', fontWeight: '400' },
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
  amountCard: {
    alignItems: 'center',
    gap: 14,
    paddingTop: 22,
    paddingBottom: 18,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.xl,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  choice: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: {
    gap: spacing.md,
    padding: 18,
    borderRadius: radii.xl,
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
  previewIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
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
