import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon } from '@/components/ui/Icon';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { deleteAccount } from '@/lib/account';
import { AppleRevokeCancelled } from '@/lib/appleRevoke';
import { intlLocale } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

/** Postgres `raise exception 'AUTH_REQUIRED'` mesajı (oturum süresi dolmuş). */
function isAuthError(error: unknown): boolean {
  return error instanceof Error && /AUTH_REQUIRED/i.test(error.message);
}

/**
 * Hesap silme onay modal'ı (Part 11 — App Store / Play Store compliance).
 * Type-DELETE pattern: kullanıcı onay kelimesini yazmadan buton kilitli.
 * Silme GERİ ALINAMAZ — soft delete / grace period yok (store kuralları hard delete bekler).
 */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const keyword = t('deleteAccount.confirmKeyword');
  const points = t('deleteAccount.warningPoints', { returnObjects: true }) as unknown as string[];
  const isOnline = useNetworkStore((s) => s.isOnline);
  const locale = useAppStore((s) => s.locale);

  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Onay kelimesi tr'de "SİL". Argümansız toLocaleUpperCase() cihazın locale'ini kullanır:
  // cihaz Türkçe değilse "sil" → "SIL" olur ve "SİL" ile eşleşmez, kullanıcı hesabını silemez.
  // Karşılaştırma, cihazın değil uygulamanın diline göre yapılmalı.
  const upper = (value: string) => value.toLocaleUpperCase(intlLocale(locale));
  const matches = upper(confirmText.trim()) === upper(keyword);
  // Hesap silme offline yapılamaz: auth + hard delete RPC ister, queue'ya alınamaz/alınmamalı.
  const canSubmit = matches && !submitting && isOnline;

  const onDelete = async () => {
    if (!canSubmit) {
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await deleteAccount();
      router.replace('/');
    } catch (e) {
      setSubmitting(false);
      if (e instanceof AppleRevokeCancelled) return;
      setError(isAuthError(e) ? t('deleteAccount.errorAuth') : t('deleteAccount.errorGeneric'));
    }
  };

  return (
    <SheetScreen
      title={t('deleteAccount.title')}
      footer={
        <>
          <Button
            label={t('deleteAccount.submit')}
            variant="danger"
            loading={submitting}
            disabled={!canSubmit}
            onPress={onDelete}
          />
          {!isOnline ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.center}>
              {t('deleteAccount.offlineHint')}
            </Text>
          ) : null}
        </>
      }
    >
      <View style={[styles.warning, { backgroundColor: colors.errorContainer }]}>
        <View style={styles.warningHead}>
          <Icon name="alert-triangle" size={20} color={colors.onErrorContainer} strokeWidth={2} />
          <Text variant="bodyLg" color="onErrorContainer" style={styles.warningTitle}>
            {t('deleteAccount.warningTitle')}
          </Text>
        </View>
        <View style={styles.points}>
          {points.map((point, i) => (
            <View key={i} style={styles.point}>
              <Text variant="labelMd" color="onErrorContainer" style={styles.pointText}>
                {'•'}
              </Text>
              <Text variant="labelMd" color="onErrorContainer" style={[styles.pointText, styles.flex1]}>
                {point}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <TextInput maxFontSizeMultiplier={1.4}
        label={t('deleteAccount.confirmPrompt', { keyword })}
        placeholder={t('deleteAccount.confirmPlaceholder')}
        value={confirmText}
        onChangeText={setConfirmText}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={onDelete}
      />

      {error ? <ErrorText style={styles.center}>{error}</ErrorText> : null}
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  center: { textAlign: 'center' },
  warning: {
    borderRadius: 20,
    padding: spacing.lg + 2,
    gap: spacing.md - 2,
  },
  warningHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md - 2,
  },
  warningTitle: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
  },
  points: {
    gap: spacing.xs + 2,
  },
  point: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
  },
  pointText: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    lineHeight: 20,
  },
});
