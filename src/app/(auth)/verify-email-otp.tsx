import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuthLink, AuthShell, FormBanner, OtpCodeInput } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { resendSignupOtp, verifySignupOtp } from '@/lib/auth';
import { verifyEmailOtpSchema, type VerifyEmailOtpForm } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';

export default function VerifyEmailOtpScreen() {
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
  } = useForm<VerifyEmailOtpForm>({
    resolver: zodResolver(verifyEmailOtpSchema),
    defaultValues: { token: '' },
  });

  const onSubmit = async (values: VerifyEmailOtpForm) => {
    setFormError('');
    setInfo('');
    setLoading(true);
    // verifyOtp (type signup) → e-postayı onaylar + full session açar (lib/auth).
    const res = await verifySignupOtp({
      email: email ?? '',
      token: values.token,
    });
    setLoading(false);
    if (res.success) {
      // Session açıldı; auth guard da yönlendirir ama açıkça dashboard'a geç.
      router.replace('/(tabs)/dashboard');
    } else {
      setFormError(t(res.errorKey));
    }
  };

  const handleResend = async () => {
    setFormError('');
    setInfo('');
    setResending(true);
    const res = await resendSignupOtp({ email: email ?? '' });
    setResending(false);
    if (res.success) {
      setInfo(t('auth.verifyEmailOtp.otpResent'));
    } else {
      setFormError(t(res.errorKey));
    }
  };

  return (
    <AuthShell
      title={t('auth.verifyEmailOtp.title')}
      subtitle={t('auth.verifyEmailOtp.subtitle', { email: email ?? '' })}
    >
      <Controller
        control={control}
        name="token"
        render={({ field: { onChange, onBlur, value } }) => (
          <OtpCodeInput
            label={t('auth.verifyEmailOtp.codeLabel')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.token?.message ? t(errors.token.message) : undefined}
          />
        )}
      />

      <FormBanner tone="error" message={formError} />
      <FormBanner tone="info" message={info} />

      {!isOnline ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.centerText}>
          {t('auth.offlineLoginUnavailable')}
        </Text>
      ) : null}

      <Button
        label={t('auth.verifyEmailOtp.submit')}
        loading={loading}
        disabled={!isOnline}
        onPress={handleSubmit(onSubmit)}
      />

      <View style={styles.linkWrap}>
        <AuthLink
          label={resending ? t('auth.verifyEmailOtp.resending') : t('auth.verifyEmailOtp.resend')}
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
