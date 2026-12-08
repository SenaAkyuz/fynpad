import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountRow } from '@/components/accounts/AccountRow';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { CategoryPicker } from '@/components/quick-add/CategoryPicker';
import { CurrencyRow } from '@/components/quick-add/CurrencyRow';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { RecurringConfig } from '@/components/quick-add/RecurringConfig';
import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { useAccounts } from '@/hooks/useAccounts';
import { useDeleteRecurringRule, useUpdateRecurringRule } from '@/hooks/useRecurringRules';
import { recurringRuleSchema, type RecurringRuleForm } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Currency, Locale, RecurringRule } from '@/types';
import { useRouter } from '@/lib/navigation';

export type RecurringRuleEditModalProps = {
  /** Düzenlenecek kural — yalnızca düzenleme açıkken mount edilir (rule daima dolu). */
  rule: RecurringRule;
  categories: Category[];
  locale: Locale;
  onClose: () => void;
};

function ruleToForm(rule: RecurringRule): RecurringRuleForm {
  return {
    frequency: rule.frequency,
    dayOfWeek: rule.dayOfWeek,
    dayOfMonth: rule.dayOfMonth,
    monthOfYear: rule.monthOfYear,
    startDate: rule.startDate,
    endDate: rule.endDate,
  };
}

/**
 * Tekrarlayan kural düzenleme/silme sheet'i. RecurringConfig + tutar/kategori/para/not
 * reuse eder. Brief 4.3: kaydet yalnızca ileri tarihli üretimi etkiler (geçmiş işlemler durur);
 * sil → FK ON DELETE SET NULL ile geçmiş işlemler korunur. kind sabittir (oluşturmada belirlenir).
 */
export function RecurringRuleEditModal({ rule, categories, locale, onClose }: RecurringRuleEditModalProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const updateRule = useUpdateRecurringRule();
  const deleteRule = useDeleteRecurringRule();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const insets = useSafeAreaInsets();

  const [amount, setAmount] = useState(rule.amount);
  const [categoryId, setCategoryId] = useState(rule.categoryId);
  const [currency, setCurrency] = useState<Currency>(rule.currency);
  const [note, setNote] = useState(rule.note ?? '');
  const [config, setConfig] = useState<RecurringRuleForm>(() => ruleToForm(rule));
  const [error, setError] = useState('');
  const { data: accounts = [] } = useAccounts();
  // Arşivlenmiş olsa da kuralın mevcut hesabı listede kalır.
  const selectableAccounts = useMemo(
    () => accounts.filter((a) => !a.archivedAt || a.id === rule.accountId),
    [accounts, rule.accountId]
  );
  const [accountId, setAccountId] = useState<string | null>(rule.accountId);
  const chosenAccount = selectableAccounts.find((a) => a.id === accountId) ?? null;
  // Hesap para birimi kuralın para birimidir; uyuşmazsa para biriminin varsayılan hesabı.
  const effectiveAccountId = chosenAccount?.currency === currency ? chosenAccount.id : null;

  // Abonelik metadata'sı (servis adı/ikon/plan) tek editor'de yönetilir: subscription-edit.
  // Bu modal yalnızca temel kural alanlarını düzenler + abonelik editor'üne yönlendirir.
  const openSubscriptionEditor = (params: { id: string } | { fromRecurringId: string }) => {
    onClose();
    // RN Modal kapanırken itilen yerel modal iOS'ta yutulabiliyor: kapanış animasyonundan sonra aç.
    setTimeout(() => router.push({ pathname: '/subscription-edit', params }), 350);
  };

  const onSave = () => {
    setError('');
    if (amount <= 0) {
      setError(t('errors.transaction.amountPositive'));
      return;
    }
    if (!categoryId) {
      setError(t('errors.transaction.categoryRequired'));
      return;
    }
    const parsed = recurringRuleSchema.safeParse(config);
    if (!parsed.success) {
      setError(t('errors.validation.recurringConfigIncomplete'));
      return;
    }
    const payload = {
      id: rule.id,
      patch: {
        amount,
        categoryId,
        currency,
        note: note.trim() ? note.trim() : null,
        frequency: parsed.data.frequency,
        dayOfWeek: parsed.data.dayOfWeek ?? null,
        dayOfMonth: parsed.data.dayOfMonth ?? null,
        monthOfYear: parsed.data.monthOfYear ?? null,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate ?? null,
        // Yalnızca ileride üretilecek işlemleri etkiler; geçmiş işlemler yerinde kalır.
        ...(effectiveAccountId !== rule.accountId ? { accountId: effectiveAccountId } : {}),
      },
    };

    // Çevrimdışı: 'online' networkMode ile mutation paused olur, onSuccess/onError tetiklenmez →
    // fire-and-forget ile kuyruğa düşür, modal'ı hemen kapat.
    if (!isOnline) {
      updateRule.mutate(payload);
      onClose();
      return;
    }
    updateRule.mutate(payload, {
      onSuccess: () => onClose(),
      onError: () => setError(t('errors.recurring.updateFailed')),
    });
  };

  const onDelete = () => {
    Alert.alert(t('recurring.deleteConfirmTitle'), t('recurring.deleteConfirmMessage'), [
      { text: t('recurring.deleteCancel'), style: 'cancel' },
      {
        text: t('recurring.deleteConfirmAction'),
        style: 'destructive',
        onPress: () => {
          if (!isOnline) {
            deleteRule.mutate(rule.id);
            onClose();
            return;
          }
          deleteRule.mutate(rule.id, {
            onSuccess: () => onClose(),
            onError: () => setError(t('errors.recurring.deleteFailed')),
          });
        },
      },
    ]);
  };

  const busy = updateRule.isPending || deleteRule.isPending;

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel={t('common.close', { defaultValue: 'Close' })}
            onPress={onClose}
          />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surfaceContainerLowest,
                marginTop: insets.top + spacing.xl,
              },
            ]}
          >
            <View style={[styles.grabber, { backgroundColor: colors.surfaceContainerHighest }]} />
            <View style={styles.header}>
              <Text variant="headlineMd" accessibilityRole="header" numberOfLines={2} style={styles.title}>
                {t('recurring.editTitle')}
              </Text>
              <IconButton
                icon="x"
                size={40}
                style={{ backgroundColor: colors.surfaceContainer }}
                accessibilityLabel={t('common.close', {
                  defaultValue: 'Close',
                })}
                onPress={onClose}
              />
            </View>

            <ScrollView
              style={styles.scroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              {/* Bu kural zaten abonelik → metadata (servis/ikon/plan) için abonelik editor'üne yönlendir. */}
              {rule.isSubscription ? (
                <View style={[styles.banner, { backgroundColor: colors.background }]}>
                  <Icon name="credit-card" size={18} color={colors.onSurface} strokeWidth={2} />
                  <View style={styles.bannerText}>
                    <Text variant="bodyMd" color="onSurfaceVariant" style={styles.bannerHint}>
                      {t('recurringEdit.isSubscriptionBanner')}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={6}
                      onPress={() => openSubscriptionEditor({ id: rule.id })}
                    >
                      <Text variant="labelMd" color="onSurface" style={styles.link}>
                        {t('recurringEdit.editAsSubscription')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              <AmountInput value={amount} onChange={setAmount} currency={currency} locale={locale} />

              <View style={styles.section}>
                <Text variant="labelMd" color="onSurfaceVariant">
                  {t('quickAdd.category')}
                </Text>
                <CategoryPicker
                  categories={categories}
                  kind={rule.kind}
                  value={categoryId}
                  onChange={setCategoryId}
                  onAddPress={() => undefined}
                />
              </View>

              <CurrencyRow value={currency} onChange={setCurrency} />
              {selectableAccounts.length > 1 ? (
                <View style={[styles.accountGroup, { backgroundColor: colors.background }]}>
                  <AccountRow
                    accounts={selectableAccounts}
                    value={effectiveAccountId}
                    fallback={
                      selectableAccounts.find((a) => a.isDefault && a.currency === currency) ?? null
                    }
                    onChange={(a) => {
                      setAccountId(a.id);
                      setCurrency(a.currency);
                    }}
                  />
                </View>
              ) : null}
              <NoteInput value={note} onChange={setNote} />

              <RecurringConfig value={config} onChange={setConfig} locale={locale} />

              {/* Plain recurring (gider) → aboneliğe çevirme girişi (subscription-edit convert mode). */}
              {rule.kind === 'expense' && !rule.isSubscription ? (
                <Button
                  label={t('recurringEdit.convertToSubscription')}
                  variant="outline"
                  onPress={() => openSubscriptionEditor({ fromRecurringId: rule.id })}
                />
              ) : null}

              <ErrorText style={styles.error}>{error}</ErrorText>
            </ScrollView>

            <View
              style={[
                styles.footer,
                { paddingBottom: Math.max(insets.bottom, spacing.xl) },
              ]}
            >
              <Button label={t('categoryEdit.save')} loading={updateRule.isPending} onPress={onSave} />
              <Button
                label={t('recurring.deleteConfirmAction')}
                variant="ghostDanger"
                loading={deleteRule.isPending}
                disabled={busy}
                onPress={onDelete}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  accountGroup: { borderRadius: 18, overflow: 'hidden' },
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
    maxHeight: '100%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    flexShrink: 1,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
  },
  // Maket sheet başlığı (SheetScreen ile aynı): 14/20/6 boşluk, 24/600 −0.7 başlık, 40pt #EDEEF0 kapat.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 6,
  },
  title: {
    flex: 1,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.7,
  },
  scroll: {
    flexShrink: 1,
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: 22,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg + 4,
  },
  bannerText: {
    flex: 1,
    gap: spacing.sm,
  },
  bannerHint: {
    fontSize: 14,
    lineHeight: 20,
  },
  link: {
    textDecorationLine: 'underline',
  },
  section: {
    gap: spacing.md,
  },
  error: {
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: spacing.md,
    gap: 10,
  },
});
