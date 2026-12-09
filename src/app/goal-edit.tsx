import { zodResolver } from '@hookform/resolvers/zod';
import { OtherCurrencyPicker, currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { PlatformDatePicker } from '@/components/ui/PlatformDatePicker';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Pressable, StyleSheet, View } from 'react-native';

import { GoalContributionHistory } from '@/components/goals/GoalContributionHistory';
import { GoalIconPicker } from '@/components/goals/GoalIconPicker';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import {
  useAddToGoal,
  useCreateGoal,
  useDeleteGoal,
  useGoals,
  useSubtractFromGoal,
  useUpdateGoal,
} from '@/hooks/useGoals';
import { formatAbsoluteDate, formatCurrency, toISODate } from '@/lib/format';
import { maybeShowInterstitial } from '@/lib/interstitialAd';
import { makeGoalSchema, type GoalForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { SCRIM, radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Goal, Locale } from '@/types';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';

export default function GoalEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: goals = [], isLoading } = useGoals();
  const editing = id ? goals.find((g) => g.id === id) ?? null : null;

  // Edit modunda hedef henüz cache'te yoksa kısa spinner.
  if (id && !editing && isLoading) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }

  return <GoalEditForm editing={editing} />;
}

function GoalEditForm({ editing }: { editing: Goal | null }) {
  const [otherCurrencyOpen, setOtherCurrencyOpen] = useState(false);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const mainCurrency = useMainCurrency();

  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const deleteGoal = useDeleteGoal();
  const addToGoal = useAddToGoal();
  const subtractFromGoal = useSubtractFromGoal();

  const today = toISODate(new Date());

  // Düzenlemede kayıtlı (geçmiş olabilir) son tarih değiştirilmeden kaydedilebilir;
  // yeni seçilen tarih bugün veya sonrası olmalı (bkz. isGoalTargetDateAllowed).
  const originalTargetDate = editing?.targetDate ?? null;
  const schema = useMemo(() => makeGoalSchema({ originalTargetDate }), [originalTargetDate]);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { isValid, isDirty },
  } = useForm<GoalForm>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: editing
      ? {
          name: editing.name,
          description: editing.description ?? '',
          iconKey: editing.iconKey ?? 'star',
          targetAmount: editing.targetAmount,
          currency: editing.currency,
          targetDate: editing.targetDate,
          currentAmount: editing.currentAmount,
        }
      : {
          name: '',
          description: '',
          iconKey: 'plane',
          targetAmount: 0,
          currency: mainCurrency,
          targetDate: null,
          currentAmount: 0,
        },
  });

  const currency = watch('currency');
  const targetDate = watch('targetDate');

  // Kaydet pasifken nedenini göster (sessizce gri buton yerine): ilk doğrulama hatası.
  const formValues = watch();
  const validation = schema.safeParse(formValues);
  const invalidReason = validation.success ? null : validation.error.issues[0]?.message ?? null;

  // +/- birikim dialog'u (Alert.prompt cross-platform değil → kendi modal'ımız).
  const [adjust, setAdjust] = useState<{ mode: 'add' | 'subtract'; amount: number } | null>(null);

  const onSubmit = async (values: GoalForm) => {
    const base = {
      name: values.name.trim(),
      description: values.description?.trim() ? values.description.trim() : null,
      targetAmount: values.targetAmount,
      currency: values.currency,
      targetDate: values.targetDate ?? null,
      iconKey: values.iconKey,
    };

    // Çevrimdışı: mutation 'online' networkMode ile paused olur → mutateAsync resolve etmez.
    // Fire-and-forget kuyruğa düşür, modal hemen kapansın.
    if (!isOnline) {
      if (editing) {
        updateGoal.mutate({ id: editing.id, ...base, currentAmount: values.currentAmount ?? editing.currentAmount });
      } else {
        createGoal.mutate(base);
      }
      router.back();
      return;
    }

    try {
      if (editing) {
        await updateGoal.mutateAsync({
          id: editing.id,
          ...base,
          currentAmount: values.currentAmount ?? editing.currentAmount,
        });
      } else {
        await createGoal.mutateAsync(base);
      }
      router.back();
      void maybeShowInterstitial(); // görev tamamlandı → frequency cap servisinde
    } catch {
      Alert.alert(t('goals.errors.saveFailed'));
    }
  };

  const onConfirmAdjust = () => {
    if (!editing || !adjust || adjust.amount <= 0) {
      setAdjust(null);
      return;
    }
    const mutation = adjust.mode === 'add' ? addToGoal : subtractFromGoal;
    const payload = { id: editing.id, amount: adjust.amount };
    setAdjust(null);
    // Offline: paused olur → fire-and-forget + kapat. Online: await + kapat, hata varsa uyar.
    if (!isOnline) {
      mutation.mutate(payload);
      router.back();
      return;
    }
    mutation.mutate(payload, {
      onSuccess: () => router.back(),
      onError: () => Alert.alert(t('goals.errors.saveFailed')),
    });
  };

  const onDelete = () => {
    if (!editing) return;
    Alert.alert(
      t('goals.form.deleteConfirmTitle'),
      t('goals.form.deleteConfirmMessage', { name: editing.name }),
      [
        { text: t('goals.form.deleteCancel'), style: 'cancel' },
        {
          text: t('goals.form.deleteConfirmAction'),
          style: 'destructive',
          onPress: () => {
            if (!isOnline) {
              deleteGoal.mutate(editing.id);
              router.back();
              return;
            }
            deleteGoal.mutate(editing.id, {
              onSuccess: () => router.back(),
              onError: () => Alert.alert(t('goals.errors.deleteFailed')),
            });
          },
        },
      ]
    );
  };

  const busy =
    createGoal.isPending ||
    updateGoal.isPending ||
    deleteGoal.isPending ||
    addToGoal.isPending ||
    subtractFromGoal.isPending;

  const hasDeadline = targetDate != null;

  // Manuel birikim UX: "+Ekle" diyaloğunda hedefe ne kadar kaldığını göster.
  const remaining = editing ? Math.max(0, editing.targetAmount - editing.currentAmount) : 0;

  return (
    <SheetScreen
      title={t(editing ? 'goals.form.editTitle' : 'goals.form.createTitle')}
      footer={
        <>
          {invalidReason ? (
            <Text
              variant="labelSm"
              color={isDirty ? 'error' : 'onSurfaceVariant'}
              style={styles.invalidHint}
              accessibilityLiveRegion="polite"
            >
              {t(invalidReason)}
            </Text>
          ) : null}
          <SubmitButton
            label={t('goals.form.save')}
            loading={createGoal.isPending || updateGoal.isPending}
            disabled={!isValid || busy}
            onPress={handleSubmit(onSubmit)}
          />
          {editing ? (
            <Button
              label={t('goals.form.delete')}
              variant="ghostDanger"
              loading={deleteGoal.isPending}
              disabled={busy}
              onPress={onDelete}
            />
          ) : null}
        </>
      }
    >
      {/* İkon — 46pt yuvarlak karolar (GoalEdit.dc.html) */}
      <View style={styles.iconSection}>
        <Text variant="labelMd">{t('goals.form.iconLabel')}</Text>
        <Controller
          control={control}
          name="iconKey"
          render={({ field: { value, onChange } }) => <GoalIconPicker value={value} onChange={onChange} />}
        />
      </View>

      {/* Hedef adı */}
      <Controller
        control={control}
        name="name"
        render={({ field: { value, onChange } }) => (
          <TextInput
            label={t('goals.form.nameLabel')}
            placeholder={t('goals.form.namePlaceholder')}
            value={value}
            onChangeText={onChange}
            maxLength={100}
          />
        )}
      />

      {/* Açıklama (opsiyonel) */}
      <Controller
        control={control}
        name="description"
        render={({ field: { value, onChange } }) => (
          <TextInput
            label={t('goals.form.descriptionLabel')}
            placeholder={t('goals.form.descriptionPlaceholder')}
            value={value ?? ''}
            onChangeText={onChange}
            multiline
            maxLength={200}
          />
        )}
      />

      {/* Hedef tutar: solda tutar, sağda para birimi hapları (dar ekranda alta sarar) */}
      <View style={styles.iconSection}>
        <Text variant="labelMd">{t('goals.form.targetLabel')}</Text>
        <View style={[styles.amountField, { backgroundColor: colors.background }]}>
          <View style={styles.amountSlot}>
            <Controller
              control={control}
              name="targetAmount"
              render={({ field: { value, onChange } }) => (
                <AmountInput value={value} onChange={onChange} currency={currency} locale={locale} size={30} />
              )}
            />
          </View>
          <Controller
            control={control}
            name="currency"
            render={({ field: { value, onChange } }) => (
              <View
                style={styles.pillRow}
                accessibilityRole="radiogroup"
                accessibilityLabel={t('goals.form.currencyLabel')}
              >
                {currencyChoices(value, mainCurrency).map((c) => (
                  <ChoicePill key={c} label={c} selected={value === c} onPress={() => onChange(c)} />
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
      </View>

      {/* Son tarih — "Tarih belirle" anahtarı + tarih satırı (18pt çizgi ikonlar, karo yok) */}
      <ListGroup fill="paper" inset={spacing.lg + 18 + spacing.md}>
        <DeadlineToggleRow
          label={t('goals.form.deadlineToggle')}
          value={hasDeadline}
          onValueChange={(on) => setValue('targetDate', on ? today : null, { shouldValidate: true })}
        />
        {hasDeadline ? (
          <SheetDateRow
            label={t('goals.form.deadlineLabel')}
            value={targetDate ?? today}
            minimumDate={today}
            onChange={(iso) => setValue('targetDate', iso, { shouldValidate: true })}
            locale={locale}
          />
        ) : null}
      </ListGroup>

      {/* Mevcut birikim (yalnızca düzenlemede): mürekkep kart, doğrudan düzenlenebilir tutar + hızlı +/- */}
      {editing ? (
        <View style={[styles.savedCard, { backgroundColor: colors.hero }]}>
          <Text style={[styles.savedLabel, { color: colors.onHeroVariant }]}>{t('goals.form.currentLabel')}</Text>
          <View style={styles.amountSlotRow}>
            <Controller
              control={control}
              name="currentAmount"
              render={({ field: { value, onChange } }) => (
                <AmountInput
                  value={value ?? 0}
                  onChange={onChange}
                  currency={currency}
                  locale={locale}
                  size={28}
                  tone="hero"
                />
              )}
            />
          </View>
          <View style={styles.adjustRow}>
            <HeroPill
              label={t('goals.form.addProgress')}
              tone="accent"
              disabled={busy}
              onPress={() => setAdjust({ mode: 'add', amount: 0 })}
            />
            <HeroPill
              label={t('goals.form.subtractProgress')}
              tone="dark"
              disabled={busy}
              onPress={() => setAdjust({ mode: 'subtract', amount: 0 })}
            />
          </View>
        </View>
      ) : null}

      {/* 0018: katkı geçmişi (yalnızca düzenlemede, kayıt varsa). */}
      {editing ? (
        <GoalContributionHistory goalId={editing.id} currency={editing.currency} locale={locale} />
      ) : null}

      {/* +/- birikim dialog'u */}
      <Modal visible={adjust != null} transparent animationType="fade" onRequestClose={() => setAdjust(null)}>
        <Pressable style={styles.backdrop} onPress={() => setAdjust(null)}>
          <Pressable
            style={[styles.dialog, { backgroundColor: colors.surfaceContainerLowest }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text variant="headlineSm" style={styles.dialogTitle}>
              {t(adjust?.mode === 'subtract' ? 'goals.form.subtractProgress' : 'goals.form.addProgress')}
            </Text>
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.dialogSub}>
              {adjust?.mode === 'add' && remaining > 0 && editing
                ? t('goals.addSavings.subtitle', {
                    remaining: formatCurrency(remaining, editing.currency, locale),
                  })
                : t('goals.form.progressDialogTitle')}
            </Text>
            <AmountInput
              value={adjust?.amount ?? 0}
              onChange={(v) => setAdjust((prev) => (prev ? { ...prev, amount: v } : prev))}
              currency={currency}
              locale={locale}
              size={40}
            />
            <View style={styles.dialogActions}>
              <Button
                label={t('goals.form.deleteCancel')}
                variant="secondary"
                onPress={() => setAdjust(null)}
                style={styles.flex1}
              />
              <Button
                label={t('goals.form.save')}
                disabled={(adjust?.amount ?? 0) <= 0}
                onPress={onConfirmAdjust}
                style={styles.flex1}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SheetScreen>
  );
}

/** Mürekkep kart üstündeki küçük hap buton (lime "Ekle" / koyu "Çıkar"). */
function HeroPill({
  label,
  tone,
  disabled,
  onPress,
}: {
  label: string;
  tone: 'accent' | 'dark';
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const bg = tone === 'accent' ? colors.accent : colors.heroContainer;
  const fg = tone === 'accent' ? colors.onAccent : colors.onHero;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: bg },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text variant="labelMd" style={[styles.pillLabel, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Para birimi hapı (maket): seçili mürekkep dolgu + beyaz metin, diğerleri açık gri dolgu. */
function ChoicePill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, selected }}
      onPress={onPress}
      hitSlop={4}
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

/** "Tarih belirle" satırı: 18pt soluk takvim ikonu + etiket + 50×30 anahtar (açık: mürekkep ray, lime top). */
function DeadlineToggleRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.dateRow}>
      <Icon name="calendar" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
      <Text variant="bodyMd" style={[styles.flex1, styles.rowLabel]} numberOfLines={1}>
        {label}
      </Text>
      <Switch value={value} onValueChange={onValueChange} accessibilityLabel={label} />
    </View>
  );
}

/** Beyaz grup içi tarih satırı: ikon + etiket + değer + chevron; dokununca native picker. */
function SheetDateRow({
  label,
  value,
  onChange,
  locale,
  minimumDate,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  locale: Locale;
  minimumDate?: string;
}) {
  const { colors } = useTheme();
  const [show, setShow] = useState(false);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        onPress={() => setShow(true)}
        style={({ pressed }) => [styles.dateRow, pressed && { backgroundColor: colors.surfaceContainer }]}
      >
        <Icon name="calendar" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <Text variant="bodyMd" style={[styles.flex1, styles.rowLabel]} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant">
          {formatAbsoluteDate(value, locale)}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </Pressable>
      <PlatformDatePicker
        visible={show}
        value={value}
        minimumDate={minimumDate}
        onChange={onChange}
        onClose={() => setShow(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  invalidHint: { textAlign: 'center' },
  iconSection: { gap: 10 },
  amountField: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    rowGap: 10,
    columnGap: spacing.md,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  amountSlot: { flexShrink: 1, maxWidth: '100%', flexDirection: 'row' },
  amountSlotRow: { flexDirection: 'row' },
  pillRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  choice: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  rowLabel: { fontFamily: 'Geist_500Medium', fontWeight: '500' },
  savedCard: {
    borderRadius: 18,
    padding: spacing.lg,
    gap: 10,
  },
  savedLabel: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
  },
  adjustRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  pill: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  pillLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
  },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
  backdrop: {
    flex: 1,
    backgroundColor: SCRIM,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    borderRadius: radii.xl,
    padding: spacing.xl - 4,
  },
  dialogTitle: {
    textAlign: 'center',
  },
  dialogSub: {
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
});
