import { zodResolver } from '@hookform/resolvers/zod';
import { OtherCurrencyPicker, currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { PlatformDatePicker } from '@/components/ui/PlatformDatePicker';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AccountRow } from '@/components/accounts/AccountRow';
import { ServiceIcon, ServiceIconPicker } from '@/components/subscriptions/ServiceIconPicker';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { useProfile } from '@/hooks/useProfile';
import { useAccounts } from '@/hooks/useAccounts';
import { useRecurringRules, useUpdateRecurringRule } from '@/hooks/useRecurringRules';
import {
  useCreateSubscription,
  useDeleteSubscription,
  useSubscriptions,
  useUpdateSubscription,
} from '@/hooks/useSubscriptions';
import { formatAbsoluteDate, formatCurrency, intlLocale, toISODate } from '@/lib/format';
import { maybeShowInterstitial } from '@/lib/interstitialAd';
import { requestPermissions } from '@/lib/notifications';
import { subscriptionSchema, type SubscriptionForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale, RecurringRule, Subscription } from '@/types';
import { useRouter } from '@/lib/navigation';

const DAYS = Array.from({ length: 30 }, (_, i) => i + 1);
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const LAST_DAY = 31;

export default function SubscriptionEditScreen() {
  // 3 mod: id → mevcut aboneliği düzenle · fromRecurringId → tekrarlayan kuralı aboneliğe çevir · ikisi de yok → yeni.
  const { id, fromRecurringId } = useLocalSearchParams<{ id?: string; fromRecurringId?: string }>();
  const { data: subs = [], isLoading: subsLoading } = useSubscriptions();
  const { data: rules = [], isLoading: rulesLoading } = useRecurringRules();
  const editing = id ? subs.find((s) => s.id === id) ?? null : null;
  const converting = fromRecurringId ? rules.find((r) => r.id === fromRecurringId) ?? null : null;

  // İlgili kayıt henüz cache'te yoksa kısa spinner.
  if ((id && !editing && subsLoading) || (fromRecurringId && !converting && rulesLoading)) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }

  return <SubscriptionEditForm editing={editing} converting={converting} />;
}

function SubscriptionEditForm({
  editing,
  converting,
}: {
  editing: Subscription | null;
  converting: RecurringRule | null;
}) {
  const [otherCurrencyOpen, setOtherCurrencyOpen] = useState(false);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const { data: profile } = useProfile();

  const createSub = useCreateSubscription();
  const updateSub = useUpdateSubscription();
  const deleteSub = useDeleteSubscription();
  const updateRule = useUpdateRecurringRule();

  const mode: 'edit' | 'convert' | 'create' = editing ? 'edit' : converting ? 'convert' : 'create';
  const today = toISODate(new Date());
  const now = new Date();

  // Prefill kaynağı: düzenleme → abonelik; çevirme → tekrarlayan kural. Abonelik DB constraint'i
  // gereği frequency monthly|yearly olmalı → kaynak daily/weekly ise monthly'e indir.
  const source = editing ?? converting;
  const sourceFrequency: 'monthly' | 'yearly' =
    source && (source.frequency === 'monthly' || source.frequency === 'yearly')
      ? source.frequency
      : 'monthly';

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { isValid },
  } = useForm<SubscriptionForm>({
    resolver: zodResolver(subscriptionSchema),
    mode: 'onChange',
    defaultValues: source
      ? {
          serviceName: source.serviceName ?? '',
          planName: source.planName ?? '',
          iconKey: source.iconKey ?? 'generic',
          amount: source.amount,
          currency: source.currency,
          frequency: sourceFrequency,
          dayOfMonth: source.dayOfMonth ?? now.getDate(),
          monthOfYear: source.monthOfYear ?? now.getMonth() + 1,
          startDate: source.startDate,
          endDate: source.endDate,
          note: source.note ?? '',
        }
      : {
          serviceName: '',
          planName: '',
          iconKey: 'generic',
          amount: 0,
          currency: profile?.defaultCurrency ?? 'TRY',
          frequency: 'monthly',
          dayOfMonth: now.getDate(),
          monthOfYear: now.getMonth() + 1,
          startDate: today,
          endDate: null,
          note: '',
        },
  });

  const { data: accounts = [] } = useAccounts();
  // Arşivlenmiş olsa da aboneliğin mevcut hesabı listede kalır.
  const selectableAccounts = useMemo(
    () => accounts.filter((a) => !a.archivedAt || a.id === source?.accountId),
    [accounts, source?.accountId]
  );
  const [accountId, setAccountId] = useState<string | null>(source?.accountId ?? null);

  const frequency = watch('frequency');
  const startDate = watch('startDate');
  const endDate = watch('endDate');

  const onSubmit = async (values: SubscriptionForm) => {
    const input = {
      serviceName: values.serviceName.trim(),
      planName: values.planName?.trim() ? values.planName.trim() : null,
      iconKey: values.iconKey,
      amount: values.amount,
      currency: values.currency,
      frequency: values.frequency,
      dayOfMonth: values.dayOfMonth,
      monthOfYear: values.frequency === 'yearly' ? values.monthOfYear ?? null : null,
      startDate: values.startDate,
      endDate: values.endDate ?? null,
      note: values.note?.trim() ? values.note.trim() : null,
    };
    // Hesap para birimi aboneliğin para birimidir; uyuşmazsa para biriminin varsayılan hesabı.
    const chosen = selectableAccounts.find((a) => a.id === accountId);
    const effectiveAccountId = chosen?.currency === values.currency ? chosen.id : null;
    // Düzenlemede yalnızca değiştiyse gönderilir (ileride üretilecek ödemeleri etkiler).
    const accountPatch =
      effectiveAccountId !== (source?.accountId ?? null) ? { accountId: effectiveAccountId } : {};

    // İlk kez abonelik (yeni veya çevirme): bildirim izni iste. Reddedilse de oluşturulur.
    if (mode !== 'edit') {
      const granted = await requestPermissions();
      if (!granted) {
        Alert.alert(t('subscriptions.permissions.denied'), undefined, [
          { text: t('settings.signOutCancel'), style: 'cancel' },
          {
            text: t('subscriptions.permissions.openSettings'),
            onPress: () => void Linking.openSettings(),
          },
        ]);
      }
    }

    // Çevirme modu: mevcut tekrarlayan kuralı is_subscription=true + metadata ile günceller
    // (yeni kayıt OLUŞMAZ, aynı rule.id korunur). updateRecurringRule hook'u subscriptionsKey'i
    // invalidate ettiği için liste + growth + bildirim reschedule otomatik çalışır.
    if (mode === 'convert' && converting) {
      const patch = {
        isSubscription: true,
        serviceName: input.serviceName,
        planName: input.planName,
        iconKey: input.iconKey,
        amount: input.amount,
        currency: input.currency,
        frequency: input.frequency,
        dayOfMonth: input.dayOfMonth,
        monthOfYear: input.monthOfYear,
        startDate: input.startDate,
        endDate: input.endDate,
        note: input.note,
        ...accountPatch,
      };
      if (!isOnline) {
        updateRule.mutate({ id: converting.id, patch });
        router.back();
        return;
      }
      try {
        await updateRule.mutateAsync({ id: converting.id, patch });
        router.back();
      } catch {
        Alert.alert(t('subscriptions.errors.updateFailed'));
      }
      return;
    }

    // Çevrimdışı: mutation 'online' networkMode ile paused olur → mutateAsync RESOLVE ETMEZ.
    // Bu yüzden await etme; fire-and-forget ile kuyruğa düşür, modal hemen kapansın, bağlantı
    // gelince otomatik gönderilir.
    if (!isOnline) {
      if (editing) {
        updateSub.mutate({ id: editing.id, patch: { ...input, ...accountPatch } });
      } else {
        createSub.mutate({ ...input, accountId: effectiveAccountId });
      }
      router.back();
      return;
    }

    try {
      if (editing) {
        await updateSub.mutateAsync({ id: editing.id, patch: { ...input, ...accountPatch } });
      } else {
        await createSub.mutateAsync({ ...input, accountId: effectiveAccountId });
      }
      router.back();
      void maybeShowInterstitial(); // görev tamamlandı → frequency cap servisinde
    } catch {
      Alert.alert(t(editing ? 'subscriptions.errors.updateFailed' : 'subscriptions.errors.createFailed'));
    }
  };

  const onDelete = () => {
    if (!editing) return;
    Alert.alert(t('subscriptions.form.deleteConfirmTitle'), t('subscriptions.form.deleteConfirmMessage'), [
      { text: t('subscriptions.form.deleteCancel'), style: 'cancel' },
      {
        text: t('subscriptions.form.deleteConfirmAction'),
        style: 'destructive',
        onPress: () => {
          // Offline: paused olur, onSuccess/onError tetiklenmez → modal'ı manuel kapat.
          if (!isOnline) {
            deleteSub.mutate(editing.id);
            router.back();
            return;
          }
          deleteSub.mutate(editing.id, {
            onSuccess: () => router.back(),
            onError: () => Alert.alert(t('subscriptions.errors.deleteFailed')),
          });
        },
      },
    ]);
  };

  const onFrequency = (next: 'monthly' | 'yearly') => {
    setValue('frequency', next, { shouldValidate: true });
    if (next === 'yearly' && watch('monthOfYear') == null) {
      setValue('monthOfYear', now.getMonth() + 1, { shouldValidate: true });
    }
  };

  const noEndDate = endDate == null;
  const busy = createSub.isPending || updateSub.isPending || deleteSub.isPending || updateRule.isPending;
  const titleKey =
    mode === 'edit'
      ? 'subscriptions.form.editTitle'
      : mode === 'convert'
        ? 'subscriptions.form.convertTitle'
        : 'subscriptions.addSubscription';

  // Üstteki canlı özet kartı: "Premium, aylık ₺229,99".
  const serviceName = watch('serviceName');
  const planName = watch('planName');
  const iconKey = watch('iconKey');
  const amount = watch('amount');
  const currency = watch('currency');
  const freqLabel = t(frequency === 'yearly' ? 'subscriptions.form.freqYearly' : 'subscriptions.form.freqMonthly');
  const summary = [
    planName?.trim() || null,
    `${freqLabel.toLocaleLowerCase(intlLocale(locale))} ${formatCurrency(amount || 0, currency, locale)}`,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <SheetScreen
      title={t(titleKey)}
      footer={
        <>
          <Button
            label={t(mode === 'edit' ? 'subscriptions.form.submitUpdate' : 'subscriptions.form.submitCreate')}
            loading={createSub.isPending || updateSub.isPending || updateRule.isPending}
            disabled={!isValid || busy}
            onPress={handleSubmit(onSubmit)}
          />
          {editing ? (
            <Button
              label={t('subscriptions.form.delete')}
              variant="ghostDanger"
              loading={deleteSub.isPending}
              disabled={busy}
              onPress={onDelete}
            />
          ) : null}
        </>
      }
    >
      {/* Canlı özet */}
      <View style={[styles.summary, { backgroundColor: colors.background }]}>
        <ServiceIcon iconKey={iconKey} size={56} surface="white" />
        <View style={styles.summaryTexts}>
          <Text variant="bodyLg" numberOfLines={1} style={styles.semibold}>
            {serviceName.trim() || t('subscriptions.form.serviceNamePlaceholder')}
          </Text>
          <Text variant="labelMd" color="onSurfaceVariant" numberOfLines={1} style={styles.regular}>
            {summary}
          </Text>
        </View>
      </View>

      {/* Çevirme modu: kullanıcıya mevcut kuraldan dolduğunu + eksikleri tamamlamasını anlat. */}
      {mode === 'convert' ? (
        <View style={[styles.convertHint, { backgroundColor: colors.background }]}>
          <Icon name="info" size={18} color={colors.onSurface} strokeWidth={1.9} />
          <Text variant="labelMd" color="onSurfaceVariant" style={[styles.convertHintText, styles.regular]}>
            {t('subscriptions.form.convertHint')}
          </Text>
        </View>
      ) : null}

      {/* Servis adı */}
      <Controller
        control={control}
        name="serviceName"
        render={({ field: { value, onChange } }) => (
          <TextInput
            label={t('subscriptions.form.serviceName')}
            placeholder={t('subscriptions.form.serviceNamePlaceholder')}
            value={value}
            onChangeText={onChange}
            maxLength={60}
          />
        )}
      />

      {/* Plan adı (opsiyonel) */}
      <Controller
        control={control}
        name="planName"
        render={({ field: { value, onChange } }) => (
          <TextInput
            label={t('subscriptions.form.planName')}
            placeholder={t('subscriptions.form.planNamePlaceholder')}
            value={value ?? ''}
            onChangeText={onChange}
            maxLength={60}
          />
        )}
      />

      {/* İkon */}
      <View style={[styles.section, styles.iconSection]}>
        <Text variant="labelMd">{t('subscriptions.form.icon')}</Text>
        <Controller
          control={control}
          name="iconKey"
          render={({ field: { value, onChange } }) => <ServiceIconPicker value={value} onChange={onChange} />}
        />
      </View>

      {/* Ücret + para birimi */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('subscriptions.form.amount')}</Text>
        <View style={[styles.amountCard, { backgroundColor: colors.background }]}>
          <Controller
            control={control}
            name="amount"
            render={({ field: { value, onChange } }) => (
              <View style={styles.amountField}>
                <AmountInput value={value} onChange={onChange} currency={currency} locale={locale} size={30} />
              </View>
            )}
          />
          <Controller
            control={control}
            name="currency"
            render={({ field: { value, onChange } }) => (
              <View
                style={styles.chipRow}
                accessibilityRole="radiogroup"
                accessibilityLabel={t('subscriptions.form.currency')}
              >
                {currencyChoices(value).map((c) => (
                  <Chip
                    tone="filled"
                    key={c}
                    label={c}
                    selected={value === c}
                    onPress={() => onChange(c)}
                  />
                ))}
                <Chip
                  tone="filled"
                  label={t('currencies.other')}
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
        {selectableAccounts.length > 1 ? (
          <View style={[styles.accountGroup, { backgroundColor: colors.background }]}>
            <AccountRow
              accounts={selectableAccounts}
              value={
                selectableAccounts.find((a) => a.id === accountId)?.currency === currency
                  ? accountId
                  : null
              }
              fallback={
                selectableAccounts.find((a) => a.isDefault && a.currency === currency) ?? null
              }
              onChange={(a) => {
                setAccountId(a.id);
                setValue('currency', a.currency, { shouldValidate: true });
              }}
            />
          </View>
        ) : null}
      </View>

      {/* Sıklık */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('subscriptions.form.frequency')}</Text>
        <SegmentedControl
          tone="ink"
          surface="sheet"
          options={[
            { value: 'monthly', label: t('subscriptions.form.freqMonthly') },
            { value: 'yearly', label: t('subscriptions.form.freqYearly') },
          ]}
          value={frequency}
          onChange={(v) => onFrequency(v as 'monthly' | 'yearly')}
        />
      </View>

      {/* Yıllık → hangi ay */}
      {frequency === 'yearly' ? (
        <View style={styles.section}>
          <Text variant="labelMd">{t('subscriptions.form.monthOfYear')}</Text>
          <Controller
            control={control}
            name="monthOfYear"
            render={({ field: { value } }) => (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.hRow}
                style={styles.bleed}
                contentOffset={{ x: Math.max(0, ((value ?? 1) - 2) * 90), y: 0 }}
              >
                {MONTHS.map((m) => (
                  <Chip
                    tone="filled"
                    key={m}
                    label={t(`recurring.months.${m}`)}
                    selected={value === m}
                    onPress={() => setValue('monthOfYear', m, { shouldValidate: true })}
                  />
                ))}
              </ScrollView>
            )}
          />
        </View>
      ) : null}

      {/* Yenilenme günü */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('subscriptions.form.dayOfMonth')}</Text>
        <Controller
          control={control}
          name="dayOfMonth"
          render={({ field: { value } }) => (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hRow}
              style={styles.bleed}
              contentOffset={{ x: Math.max(0, (Math.min(value, 30) - 3) * (DAY_SIZE + DAY_GAP)), y: 0 }}
            >
              {DAYS.map((d) => (
                <DayButton
                  key={d}
                  label={String(d)}
                  active={value === d}
                  onPress={() => setValue('dayOfMonth', d, { shouldValidate: true })}
                />
              ))}
              <DayButton
                label={t('recurring.lastDayOfMonth')}
                wide
                active={value === LAST_DAY}
                onPress={() => setValue('dayOfMonth', LAST_DAY, { shouldValidate: true })}
              />
            </ScrollView>
          )}
        />
      </View>

      {/* Başlangıç / Süresiz / Bitiş (maket: tek gri grup, 18pt düz ikonlar) */}
      <View style={[styles.dateGroup, { backgroundColor: colors.background }]}>
        <Controller
          control={control}
          name="startDate"
          render={({ field: { value, onChange } }) => (
            <SheetDateRow
              label={t('subscriptions.form.startDate')}
              value={value}
              onChange={(iso) => {
                onChange(iso);
                if (endDate && endDate < iso) {
                  setValue('endDate', iso, { shouldValidate: true });
                }
              }}
              locale={locale}
            />
          )}
        />
        <GroupDivider />
        <ToggleRow
          label={t('subscriptions.form.noEndDate')}
          value={noEndDate}
          onValueChange={(noEnd) => setValue('endDate', noEnd ? null : startDate, { shouldValidate: true })}
        />
        {!noEndDate ? <GroupDivider /> : null}
        {!noEndDate ? (
          <SheetDateRow
            label={t('subscriptions.form.endDate')}
            value={endDate ?? startDate}
            minimumDate={startDate}
            onChange={(iso) => setValue('endDate', iso, { shouldValidate: true })}
            locale={locale}
          />
        ) : null}
      </View>

      {/* Not */}
      <Controller
        control={control}
        name="note"
        render={({ field: { value, onChange } }) => <NoteInput value={value ?? ''} onChange={onChange} />}
      />
    </SheetScreen>
  );
}

const DAY_SIZE = 40;
const DAY_GAP = 6;

/** Yatay kayan gün seçici karosu (seçili = mürekkep). */
function DayButton({
  label,
  active,
  wide,
  onPress,
}: {
  label: string;
  active: boolean;
  wide?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.day,
        wide && styles.dayWide,
        { backgroundColor: active ? colors.primary : colors.background },
        pressed && styles.pressed,
      ]}
    >
      <Text variant="labelMd" numberOfLines={1} style={{ color: active ? colors.onPrimary : colors.onSurface }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Tarih grubunda satırlar arası ince çizgi (ikon hizasından başlar). */
function GroupDivider() {
  const { colors } = useTheme();
  return <View style={[styles.groupDivider, { backgroundColor: colors.outlineVariant }]} />;
}

/** Tarih grubundaki anahtar satırı (maket "Süresiz"): düz ikon + etiket + 50×30 anahtar. */
function ToggleRow({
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
      <Icon name="repeat" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
      <Text variant="bodyMd" style={[styles.flex1, styles.rowLabel]} numberOfLines={1}>
        {label}
      </Text>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value }}
        hitSlop={8}
        onPress={() => onValueChange(!value)}
        style={[styles.track, { backgroundColor: value ? colors.onSurface : colors.surfaceContainerHighest }]}
      >
        <View
          style={[
            styles.knob,
            value
              ? { right: 3, backgroundColor: colors.accent }
              : { left: 3, backgroundColor: colors.surfaceContainerLowest },
          ]}
        />
      </Pressable>
    </View>
  );
}

/** Gri grup içi tarih satırı: ikon + etiket + değer + chevron; dokununca native picker. */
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
  accountGroup: { borderRadius: 18, overflow: 'hidden' },
  flex1: { flex: 1 },
  semibold: { fontFamily: 'Geist_600SemiBold', fontWeight: '600' },
  regular: { fontFamily: 'Geist_400Regular', fontWeight: '400' },
  section: { gap: spacing.md - 2 },
  iconSection: { gap: spacing.md },
  rowLabel: { fontFamily: 'Geist_500Medium', fontWeight: '500' },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md + 2,
    padding: spacing.md + 2,
    borderRadius: 20,
  },
  summaryTexts: { flex: 1, gap: 2 },
  convertHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
  },
  convertHintText: { flex: 1, lineHeight: 20 },
  amountCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.lg,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    rowGap: spacing.sm,
    columnGap: spacing.md,
  },
  // Dar ekranda (320pt) para birimi çipleri tutarın altına iner; tutar asla sıkışmaz.
  amountField: { flexGrow: 1, flexBasis: 120, minWidth: 120 },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  // Yatay kaydırma kenara kadar uzansın (SheetScreen içerik padding'i 24).
  bleed: { marginHorizontal: -spacing.xl },
  hRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAY_GAP,
    paddingHorizontal: spacing.xl,
  },
  day: {
    minWidth: DAY_SIZE,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayWide: { paddingHorizontal: spacing.md },
  dateGroup: { borderRadius: 18, overflow: 'hidden' },
  groupDivider: { height: 1, marginLeft: spacing.lg + 18 + spacing.md },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  track: { width: 50, height: 30, borderRadius: 15 },
  knob: { position: 'absolute', top: 3, width: 24, height: 24, borderRadius: 12 },
  pressed: { opacity: 0.8 },
});
