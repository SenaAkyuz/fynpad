import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { OtherCurrencyPicker, currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { ACCOUNT_ICONS, ACCOUNT_TYPE_META, accountName } from '@/components/accounts/accountMeta';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Screen } from '@/components/ui/Screen';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import {
  useAccountBalances,
  useArchiveAccount,
  useCreateAccount,
  useDeleteAccount,
  useUpdateAccount,
} from '@/hooks/useAccounts';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';
import { ACCOUNT_TYPES, type Account, type AccountType } from '@/types/account';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useDebtPayments, useDebts } from '@/hooks/useDebts';
import { useInstallmentPlans } from '@/hooks/useInstallments';

export default function AccountEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { accounts, balances, isLoading } = useAccountBalances();
  const plans = useInstallmentPlans().data;
  const debts = useDebts().data;
  const debtPayments = useDebtPayments().data;
  const editing = id ? (accounts.find((a) => a.id === id) ?? null) : null;
  // Sunucu, taksit planı veya borç kaydı bağlı hesabın silinmesini reddeder (iptal edilmiş olsa bile).
  // Bunları da hareket say ki kullanıcıya "Sil" yerine "Arşivle" sunulsun.
  const linked =
    !!editing &&
    ((plans ?? []).some((p) => p.accountId === editing.id) ||
      (debts ?? []).some((d) => d.accountId === editing.id) ||
      (debtPayments ?? []).some((d) => d.accountId === editing.id));

  if (id && !editing && isLoading) {
    return (
      <Screen center edges={['top', 'bottom']}>
        <Spinner />
      </Screen>
    );
  }
  return (
    <AccountEditForm
      editing={editing}
      hasActivity={editing ? linked || (balances.get(editing.id)?.activityCount ?? 0) > 0 : false}
    />
  );
}

function parseDay(text: string): number | null {
  if (!text.trim()) return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : NaN;
}

function AccountEditForm({
  editing,
  hasActivity,
}: {
  editing: Account | null;
  hasActivity: boolean;
}) {
  const [otherCurrencyOpen, setOtherCurrencyOpen] = useState(false);
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const mainCurrency = useMainCurrency();

  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const archiveAccount = useArchiveAccount();
  const deleteAccount = useDeleteAccount();

  const isDefault = !!editing?.isDefault;
  const [name, setName] = useState(editing ? accountName(editing, t) : '');
  const [type, setType] = useState<AccountType>(editing?.type ?? 'bank');
  const [currency, setCurrency] = useState<Currency>(
    editing?.currency ?? mainCurrency
  );
  const [iconKey, setIconKey] = useState<string | null>(editing?.iconKey ?? null);
  // Kartta kullanıcı "mevcut borç"u pozitif girer; DB'de negatif saklanır.
  const [opening, setOpening] = useState(editing ? Math.abs(editing.openingBalance) : 0);
  const [limit, setLimit] = useState(editing?.creditLimit ?? 0);
  const [statementDay, setStatementDay] = useState(editing?.statementDay?.toString() ?? '');
  const [dueDay, setDueDay] = useState(editing?.dueDay?.toString() ?? '');
  const [error, setError] = useState('');
  // İstemci UUID'si form ömrü boyunca sabit → çift dokunma/tekrar denemede tek hesap.
  const [newId] = useState(() => Crypto.randomUUID());

  const isCard = type === 'credit_card';
  const currencyLocked = !!editing && hasActivity;
  const busy =
    createAccount.isPending ||
    updateAccount.isPending ||
    archiveAccount.isPending ||
    deleteAccount.isPending;

  const onSave = async () => {
    setError('');
    const trimmed = name.trim();
    if (!isDefault && !trimmed) return setError(t('accounts.errors.nameRequired'));
    const sDay = isCard ? parseDay(statementDay) : null;
    const dDay = isCard ? parseDay(dueDay) : null;
    if (Number.isNaN(sDay) || Number.isNaN(dDay)) return setError(t('accounts.errors.invalidDay'));

    const fields = {
      // Varsayılan hesabın adı i18n anahtarı olarak kalır (dil değişince doğru görünsün).
      name: isDefault ? editing!.name : trimmed.slice(0, 60),
      type,
      currency,
      openingBalance: isCard ? -opening : opening,
      iconKey,
      creditLimit: isCard && limit > 0 ? limit : null,
      statementDay: sDay,
      dueDay: dDay,
    };

    const run = () =>
      editing
        ? updateAccount.mutateAsync({ id: editing.id, patch: fields })
        : createAccount.mutateAsync({ id: newId, ...fields });

    if (!isOnline) {
      void run();
      router.back();
      return;
    }
    try {
      await run();
      router.back();
    } catch {
      setError(t('accounts.errors.saveFailed'));
    }
  };

  const onArchiveToggle = () => {
    if (!editing) return;
    const archived = !editing.archivedAt;
    const exec = () => {
      archiveAccount.mutate(
        { id: editing.id, archived },
        { onError: () => Alert.alert(t('accounts.errors.archiveFailed')) }
      );
      router.back();
    };
    if (!archived) return exec();
    Alert.alert(t('accounts.confirm.archiveTitle'), t('accounts.confirm.archiveMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('accounts.edit.archive'), onPress: exec },
    ]);
  };

  const onDelete = () => {
    if (!editing) return;
    Alert.alert(t('accounts.confirm.deleteTitle'), t('accounts.confirm.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          if (!isOnline) {
            deleteAccount.mutate(editing.id);
            router.back();
            return;
          }
          deleteAccount
            .mutateAsync(editing.id)
            .then(() => router.back())
            .catch(() => Alert.alert(t('accounts.errors.deleteFailed')));
        },
      },
    ]);
  };

  return (
    <SheetScreen
      title={t(editing ? 'accounts.edit.editTitle' : 'accounts.edit.createTitle')}
      onClose={() => router.back()}
      footer={
        <>
          {error ? (
            <Text variant="bodyMd" color="error" style={styles.centered}>
              {error}
            </Text>
          ) : null}
          <SubmitButton
            label={t('accounts.edit.save')}
            loading={isOnline && (createAccount.isPending || updateAccount.isPending)}
            disabled={busy}
            onPress={() => void onSave()}
          />
          {editing && !isDefault ? (
            hasActivity || editing.archivedAt ? (
              <Button
                label={t(editing.archivedAt ? 'accounts.edit.unarchive' : 'accounts.edit.archive')}
                variant="ghost"
                disabled={busy}
                onPress={onArchiveToggle}
              />
            ) : (
              <Button
                label={t('accounts.edit.delete')}
                variant="ghostDanger"
                disabled={busy}
                onPress={onDelete}
              />
            )
          ) : null}
        </>
      }
    >
      {isDefault ? (
        <Text variant="bodyMd" color="onSurfaceVariant">
          {t('accounts.edit.defaultHint')}
        </Text>
      ) : (
        <TextInput
          label={t('accounts.edit.name')}
          placeholder={t('accounts.edit.namePlaceholder')}
          value={name}
          onChangeText={setName}
          maxLength={60}
          autoCapitalize="words"
        />
      )}

      <View style={styles.section}>
        <Text variant="labelMd">{t('accounts.edit.type')}</Text>
        <View style={styles.pills} accessibilityRole="radiogroup">
          {ACCOUNT_TYPES.map((ty) => (
            <Pill
              key={ty}
              label={t(`accounts.types.${ty}`)}
              selected={type === ty}
              onPress={() => setType(ty)}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text variant="labelMd">{t('accounts.edit.currency')}</Text>
        <View style={styles.pills} accessibilityRole="radiogroup">
          {currencyChoices(currency, mainCurrency).map((c) => (
            <Pill
              key={c}
              label={c}
              selected={currency === c}
              disabled={currencyLocked && currency !== c}
              onPress={() => setCurrency(c)}
            />
          ))}
          {!currencyLocked ? (
            <Pill
              label={t('currencies.other')}
              selected={false}
              onPress={() => setOtherCurrencyOpen(true)}
            />
          ) : null}
          <OtherCurrencyPicker
            visible={otherCurrencyOpen}
            value={currency}
            onSelect={setCurrency}
            onClose={() => setOtherCurrencyOpen(false)}
          />
        </View>
        {currencyLocked ? (
          <Text variant="labelSm" color="onSurfaceVariant">
            {t('accounts.edit.currencyLocked')}
          </Text>
        ) : null}
      </View>

      <View style={[styles.amountCard, { backgroundColor: colors.background }]}>
        <Text variant="labelMd" color="onSurfaceVariant">
          {t(isCard ? 'accounts.edit.currentDebt' : 'accounts.edit.openingBalance')}
        </Text>
        <AmountInput
          value={opening}
          onChange={setOpening}
          currency={currency}
          locale={locale}
          size={44}
        />
      </View>

      {isCard ? (
        <View style={styles.section}>
          <View style={[styles.amountCard, { backgroundColor: colors.background }]}>
            <Text variant="labelMd" color="onSurfaceVariant">
              {t('accounts.edit.creditLimit')}
            </Text>
            <AmountInput
              value={limit}
              onChange={setLimit}
              currency={currency}
              locale={locale}
              size={32}
            />
          </View>
          <View style={styles.days}>
            <TextInput
              label={t('accounts.edit.statementDay')}
              placeholder={t('accounts.edit.dayPlaceholder')}
              value={statementDay}
              onChangeText={(v) => setStatementDay(v.replace(/\D/g, '').slice(0, 2))}
              keyboardType="number-pad"
              containerStyle={styles.dayField}
            />
            <TextInput
              label={t('accounts.edit.dueDay')}
              placeholder={t('accounts.edit.dayPlaceholder')}
              value={dueDay}
              onChangeText={(v) => setDueDay(v.replace(/\D/g, '').slice(0, 2))}
              keyboardType="number-pad"
              containerStyle={styles.dayField}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text variant="labelMd">{t('accounts.edit.icon')}</Text>
        <View style={styles.icons}>
          {ACCOUNT_ICONS.map((icon) => {
            const selected = (iconKey ?? ACCOUNT_TYPE_META[type].icon) === icon;
            return (
              <Pressable
                key={icon}
                accessibilityRole="radio"
                accessibilityLabel={icon}
                accessibilityState={{ checked: selected }}
                onPress={() => setIconKey(icon === ACCOUNT_TYPE_META[type].icon ? null : icon)}
                style={({ pressed }) => [styles.iconCell, pressed && styles.pressed]}
              >
                <CategoryIcon
                  icon={icon}
                  tone={ACCOUNT_TYPE_META[type].tone}
                  selected={selected}
                  size={44}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
    </SheetScreen>
  );
}

function Pill({
  label,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: selected ? colors.accent : colors.surfaceContainer },
        disabled && styles.disabled,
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

const styles = StyleSheet.create({
  centered: { textAlign: 'center' },
  section: { gap: spacing.md },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 18,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.xl,
  },
  days: { flexDirection: 'row', gap: spacing.md },
  dayField: { flex: 1 },
  icons: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  iconCell: { width: '16.66%', alignItems: 'center' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.8 },
});
