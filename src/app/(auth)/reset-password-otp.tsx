import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  AuthLink,
  AuthShell,
  AuthTextInput,
  FormBanner,
  OtpCodeInput,
} from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useResendCooldown } from '@/hooks/useResendCooldown';
import { sendPasswordResetEmail, verifyPasswordResetOtp } from '@/lib/auth';
import { resetPasswordOtpSchema, type ResetPasswordOtpForm } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useRouter } from '@/lib/navigation';

export default function ResetPasswordOtpScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const email = typeof emailParam === 'string' ? emailParam.trim() : '';
  const isOnline = useNetworkStore((s) => s.isOnline);
  const cooldown = useResendCooldown();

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

  // E-posta parametresi yoksa (deep link / state kaybı) API'ye '' gönderme → başa dön.
  useEffect(() => {
    if (!email) router.replace('/(auth)/forgot-password');
  }, [email, router]);

  const onSubmit = async (values: ResetPasswordOtpForm) => {
    if (!email) return;
    setFormError('');
    setInfo('');
    setLoading(true);
    // verifyOtp → recovery session → updateUser tek adımda (lib/auth).
    const res = await verifyPasswordResetOtp({
      email,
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
    if (!email || cooldown.remaining > 0) return;
    setFormError('');
    setInfo('');
    setResending(true);
    const res = await sendPasswordResetEmail({ email });
    setResending(false);
    if (res.success) {
      cooldown.start();
      setInfo(t('auth.resetPasswordOtp.otpResent'));
    } else {
      setFormError(t(res.errorKey));
    }
  };

  if (!email) return null;

  return (
    <AuthShell
      title={t('auth.resetPasswordOtp.title')}
      subtitle={t('auth.resetPasswordOtp.subtitle', { email })}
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
          <AuthTextInput
            label={t('auth.resetPasswordOtp.newPasswordLabel')}
            placeholder={t('auth.resetPasswordOtp.newPasswordPlaceholder')}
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
          <AuthTextInput
            label={t('auth.resetPasswordOtp.confirmPasswordLabel')}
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
            resending
              ? t('auth.resetPasswordOtp.resending')
              : cooldown.remaining > 0
                ? t('auth.resendIn', { seconds: cooldown.remaining })
                : t('auth.resetPasswordOtp.resend')
          }
          onPress={handleResend}
          disabled={!isOnline || resending || loading || cooldown.remaining > 0}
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
