import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/ErrorText';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { authCapabilitiesKey } from '@/hooks/useAuthCapabilities';
import { reauthenticateWithPassword, sendPasswordResetEmail, updatePassword } from '@/lib/auth';
import { passwordFormSchema, type ChangePasswordForm } from '@/lib/validation';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useToastStore } from '@/stores/useToastStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

/**
 * Ayarlar → Hesap'tan açılır. Google ile giren (şifresiz) kullanıcı hesabına şifre ekler
 * ('create' modu), mevcut şifreli kullanıcı ise şifresini değiştirir ('change' modu).
 * Her iki durumda da oturum zaten açık olduğu için tek adımda `updateUser({ password })`.
 */
export default function SetPasswordScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isChange = mode === 'change';
  const isOnline = useNetworkStore((s) => s.isOnline);
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  // 'change' modunda mevcut şifre alanı da var → farklı şema.
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordForm>({
    resolver: zodResolver(passwordFormSchema(isChange)) as Resolver<ChangePasswordForm>,
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ChangePasswordForm) => {
    setFormError('');
    setLoading(true);

    // Hassas işlem → önce yeniden doğrulama. Yalnızca 'change' modunda; 'create'
    // modunda (Google-only hesaba ilk şifre) doğrulanacak mevcut şifre yoktur.
    if (isChange) {
      const reauth = await reauthenticateWithPassword({
        currentPassword: values.currentPassword,
      });
      if (!reauth.success) {
        setLoading(false);
        setFormError(t(reauth.errorKey));
        return;
      }
    }

    const res = await updatePassword({ newPassword: values.password });
    setLoading(false);
    if (res.success) {
      queryClient.setQueryData([...authCapabilitiesKey, user?.id], true);
      useToastStore
        .getState()
        .show(isChange ? 'setPassword.changeSuccess' : 'setPassword.createSuccess', 'success');
      router.back();
    } else {
      setFormError(t(res.errorKey));
    }
  };

  const onForgotPassword = async () => {
    if (!user?.email || !isOnline) return;
    setFormError('');
    setLoading(true);
    const res = await sendPasswordResetEmail({ email: user.email });
    setLoading(false);
    if (!res.success) {
      setFormError(t(res.errorKey));
      return;
    }
    router.push({ pathname: '/(auth)/reset-password-otp', params: { email: user.email } });
  };

  return (
    <SheetScreen
      title={t(isChange ? 'setPassword.changeTitle' : 'setPassword.createTitle')}
      // Değiştirmede başlık yeterli; oluşturmada alt yazı Google'ın yanı sıra e-postayla girişi açıklar.
      subtitle={isChange ? undefined : t('setPassword.createSubtitle')}
      footer={
        <>
          {!isOnline ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.center}>
              {t('auth.offlineLoginUnavailable')}
            </Text>
          ) : null}
          <Button
            label={t('setPassword.submit')}
            loading={loading}
            disabled={!isOnline}
            onPress={handleSubmit(onSubmit)}
          />
          {isChange ? (
            <Button
              label={t('setPassword.forgotPassword')}
              variant="ghost"
              disabled={!isOnline || loading}
              onPress={() => void onForgotPassword()}
            />
          ) : null}
        </>
      }
    >
      {formError ? (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <ErrorText>{formError}</ErrorText>
        </View>
      ) : null}

      {isChange ? (
        <Controller
          control={control}
          name="currentPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextInput maxFontSizeMultiplier={1.4}
              label={t('setPassword.currentPasswordLabel')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              error={errors.currentPassword?.message ? t(errors.currentPassword.message) : undefined}
            />
          )}
        />
      ) : null}

      <View style={styles.fields}>
        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextInput maxFontSizeMultiplier={1.4}
              label={t('setPassword.passwordLabel')}
              placeholder={t('setPassword.passwordPlaceholder')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password-new"
              textContentType="newPassword"
              error={errors.password?.message ? t(errors.password.message) : undefined}
            />
          )}
        />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextInput maxFontSizeMultiplier={1.4}
              label={t('setPassword.confirmPasswordLabel')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password-new"
              textContentType="newPassword"
              error={errors.confirmPassword?.message ? t(errors.confirmPassword.message) : undefined}
            />
          )}
        />
      </View>
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  center: {
    textAlign: 'center',
  },
  banner: {
    borderRadius: radii.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  fields: {
    gap: spacing.lg,
  },
});
