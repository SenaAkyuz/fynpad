import { zodResolver } from '@hookform/resolvers/zod';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { GoalIconPicker, getGoalIcon } from '@/components/goals/GoalIconPicker';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { SettingsToggle } from '@/components/settings/SettingsToggle';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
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
import { useProfile } from '@/hooks/useProfile';
import { formatAbsoluteDate, formatCurrency, fromISODate, toISODate } from '@/lib/format';
import { maybeShowInterstitial } from '@/lib/interstitialAd';
import { goalSchema, type GoalForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Goal, Locale } from '@/types';

const CURRENCIES: Currency[] = ['TRY', 'USD', 'EUR'];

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
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const { data: profile } = useProfile();

  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const deleteGoal = useDeleteGoal();
  const addToGoal = useAddToGoal();
  const subtractFromGoal = useSubtractFromGoal();

  const today = toISODate(new Date());

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { isValid },
  } = useForm<GoalForm>({
    resolver: zodResolver(goalSchema),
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
          currency: profile?.defaultCurrency ?? 'TRY',
          targetDate: null,
          currentAmount: 0,
        },
  });

  const currency = watch('currency');
  const targetDate = watch('targetDate');
  const name = watch('name');
  const iconKey = watch('iconKey');
  const targetAmount = watch('targetAmount');
  const currentAmount = watch('currentAmount');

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

  // Önizleme kartı (mürekkep): ilerleme = mevcut / hedef.
  const previewCurrent = currentAmount ?? 0;
  const progress = targetAmount > 0 ? Math.min(1, Math.max(0, previewCurrent / targetAmount)) : 0;

  return (
    <SheetScreen
      title={t(editing ? 'goals.form.editTitle' : 'goals.form.createTitle')}
      footer={
        <>
          <Button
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
      {/* İkon */}
      <View style={styles.section}>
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

      {/* Hedef tutar + para birimi */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('goals.form.targetLabel')}</Text>
        <View style={[styles.amountCard, { backgroundColor: colors.surfaceContainerLowest }]}>
          <Controller
            control={control}
            name="targetAmount"
            render={({ field: { value, onChange } }) => (
              <AmountInput value={value} onChange={onChange} currency={currency} locale={locale} size={36} />
            )}
          />
          <Controller
            control={control}
            name="currency"
            render={({ field: { value, onChange } }) => (
              <View
                style={styles.chipRow}
                accessibilityRole="radiogroup"
                accessibilityLabel={t('goals.form.currencyLabel')}
              >
                {CURRENCIES.map((c) => (
                  <Chip key={c} label={c} selected={value === c} onPress={() => onChange(c)} />
                ))}
              </View>
            )}
          />
        </View>
      </View>

      {/* Son tarih — "Tarih belirle" toggle + tarih satırı */}
      <ListGroup inset={spacing.lg + 20 + spacing.lg}>
        <SettingsToggle
          icon="calendar"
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

      {/* Mevcut birikim (sadece edit modunda) — doğrudan düzenleme */}
      {editing ? (
        <View style={styles.section}>
          <Text variant="labelMd">{t('goals.form.currentLabel')}</Text>
          <View style={[styles.amountCard, { backgroundColor: colors.surfaceContainerLowest }]}>
            <Controller
              control={control}
              name="currentAmount"
              render={({ field: { value, onChange } }) => (
                <AmountInput value={value ?? 0} onChange={onChange} currency={currency} locale={locale} size={36} />
              )}
            />
          </View>
        </View>
      ) : null}

      {/* Mürekkep önizleme kartı (+ edit modunda hızlı +/- birikim) */}
      <View style={[styles.preview, { backgroundColor: colors.hero }]}>
        <View style={styles.previewHead}>
          <View style={[styles.previewIcon, { backgroundColor: colors.accent }]}>
            <Icon name={getGoalIcon(iconKey).icon} size={18} color={colors.onAccent} strokeWidth={1.9} />
          </View>
          <Text
            variant="bodyMd"
            numberOfLines={1}
            style={[styles.previewName, { color: colors.onHero }]}
          >
            {name.trim() || t('goals.form.namePlaceholder')}
          </Text>
          {hasDeadline && targetDate ? (
            <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
              {formatAbsoluteDate(targetDate, locale)}
            </Text>
          ) : null}
        </View>

        <View style={styles.previewAmounts}>
          <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
            {t(editing ? 'goals.form.currentLabel' : 'goals.form.targetLabel')}
          </Text>
          <AmountText
            amount={editing ? previewCurrent : targetAmount}
            currency={currency}
            locale={locale}
            size={28}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
          />
        </View>

        {editing ? (
          <>
            <View style={[styles.track, { backgroundColor: colors.heroContainer }]}>
              <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: colors.accent }]} />
            </View>
            <View style={styles.previewMeta}>
              <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                {`%${Math.round(progress * 100)}`}
              </Text>
              <AmountText
                amount={targetAmount}
                currency={currency}
                locale={locale}
                size={13}
                weight="500"
                color={colors.onHeroVariant}
                dimColor={colors.onHeroVariant}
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
          </>
        ) : null}
      </View>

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

  const onPick = (event: DateTimePickerEvent, selected?: Date) => {
    // Android: dialog kapanır; iOS: inline compact.
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (event.type === 'set' && selected) {
      onChange(toISODate(selected));
    }
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        onPress={() => setShow((s) => !s)}
        style={({ pressed }) => [styles.dateRow, pressed && { backgroundColor: colors.surfaceContainer }]}
      >
        <Icon name="calendar" size={20} color={colors.onSurface} strokeWidth={1.9} />
        <Text variant="bodyMd" style={styles.flex1} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant">
          {formatAbsoluteDate(value, locale)}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </Pressable>
      {show ? (
        <View style={styles.pickerWrap}>
          <DateTimePicker
            value={fromISODate(value)}
            mode="date"
            display={Platform.OS === 'ios' ? 'compact' : 'default'}
            minimumDate={minimumDate ? fromISODate(minimumDate) : undefined}
            onChange={onPick}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  section: { gap: spacing.md },
  amountCard: {
    borderRadius: radii.xl - 4,
    padding: spacing.lg,
    gap: spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  pickerWrap: {
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  preview: {
    borderRadius: radii.xl,
    padding: spacing.lg + 2,
    gap: spacing.md,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
  },
  previewIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewName: {
    flex: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
  },
  previewAmounts: { gap: spacing.xs },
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
    backgroundColor: 'rgba(0,0,0,0.5)',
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
