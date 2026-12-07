import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuthLink, AuthShell, FormBanner, OtpCodeInput } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { sendPasswordResetEmail, verifyPasswordResetOtp } from '@/lib/auth';
import { resetPasswordOtpSchema, type ResetPasswordOtpForm } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';

export default function ResetPasswordOtpScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email: string }>();
  const isOnline = useNetworkStore((s) => s.isOnline);

  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordOtpForm>({
    resolver: zodResolver(resetPasswordOtpSchema),
    defaultValues: { token: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetPasswordOtpForm) => {
    setFormError('');
    setInfo('');
    setLoading(true);
    // verifyOtp → recovery session → updateUser tek adımda (lib/auth).
    const res = await verifyPasswordResetOtp({
      email: email ?? '',
      token: values.token,
      newPassword: values.password,
    });
    setLoading(false);
    if (res.success) {
      // verifyOtp ile recovery session açıldı → kullanıcı giriş yapmış sayılır.
      // Auth guard reset-password-otp'yi istisna tuttuğu için açıkça dashboard'a yönlendir.
      router.replace('/(tabs)/dashboard');
    } else {
      setFormError(t(res.errorKey));
    }
  };

  const handleResend = async () => {
    setFormError('');
    setInfo('');
    setResending(true);
    const res = await sendPasswordResetEmail({ email: email ?? '' });
    setResending(false);
    if (res.success) {
      setInfo(t('auth.resetPasswordOtp.otpResent'));
    } else {
      setFormError(t(res.errorKey));
    }
  };

  return (
    <AuthShell
      title={t('auth.resetPasswordOtp.title')}
      subtitle={t('auth.resetPasswordOtp.subtitle', { email: email ?? '' })}
    >
      <FormBanner tone="error" message={formError} />
      <FormBanner tone="info" message={info} />

      <Controller
        control={control}
        name="token"
        render={({ field: { onChange, onBlur, value } }) => (
          <OtpCodeInput
            label={t('auth.resetPasswordOtp.codeLabel')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.token?.message ? t(errors.token.message) : undefined}
          />
        )}
      />

      <Controller
        control={control}
        name="password"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextInput
            label={t('auth.resetPasswordOtp.newPasswordLabel')}
            placeholder={t('auth.resetPasswordOtp.newPasswordPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            secureTextEntry
            autoCapitalize="none"
            error={errors.password?.message ? t(errors.password.message) : undefined}
          />
        )}
      />

      <Controller
        control={control}
        name="confirmPassword"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextInput
            label={t('auth.resetPasswordOtp.confirmPasswordLabel')}
            placeholder={t('auth.resetPasswordOtp.confirmPasswordPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            secureTextEntry
            autoCapitalize="none"
            error={errors.confirmPassword?.message ? t(errors.confirmPassword.message) : undefined}
          />
        )}
      />

      {!isOnline ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.centerText}>
          {t('auth.offlineLoginUnavailable')}
        </Text>
      ) : null}

      <Button
        label={t('auth.resetPasswordOtp.submit')}
        loading={loading}
        disabled={!isOnline}
        onPress={handleSubmit(onSubmit)}
      />

      <View style={styles.linkWrap}>
        <AuthLink
          label={
            resending ? t('auth.resetPasswordOtp.resending') : t('auth.resetPasswordOtp.resend')
          }
          onPress={handleResend}
          disabled={!isOnline || resending || loading}
          style={styles.strongLink}
        />
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  centerText: {
    textAlign: 'center',
  },
  linkWrap: {
    alignSelf: 'center',
  },
  strongLink: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 22,
  },
});
