import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuthLink, AuthShell, FormBanner } from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { TextInput } from '@/components/ui/TextInput';
import { sendPasswordResetEmail } from '@/lib/auth';
import { forgotPasswordSchema, type ForgotPasswordForm } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordForm) => {
    setFormError('');
    setLoading(true);
    // OTP kodu gönder (deep link YOK). Başarılıysa kullanıcıyı kod giriş ekranına yönlendir.
    const res = await sendPasswordResetEmail({ email: values.email });
    setLoading(false);
    if (res.success) {
      router.push({
        pathname: '/(auth)/reset-password-otp',
        params: { email: values.email },
      });
    } else {
      setFormError(t(res.errorKey));
    }
  };

  return (
    <AuthShell title={t('auth.forgotPassword.title')} subtitle={t('auth.forgotPassword.subtitle')}>
      <FormBanner tone="error" message={formError} />

      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextInput
            label={t('auth.forgotPassword.emailLabel')}
            placeholder={t('auth.forgotPassword.emailPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            error={errors.email?.message ? t(errors.email.message) : undefined}
          />
        )}
      />

      {!isOnline ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.centerText}>
          {t('auth.offlineLoginUnavailable')}
        </Text>
      ) : null}

      <Button
        label={t('auth.forgotPassword.submit')}
        loading={loading}
        disabled={!isOnline}
        onPress={handleSubmit(onSubmit)}
      />

      <View style={styles.linkWrap}>
        <AuthLink
          label={t('auth.forgotPassword.backToLogin')}
          onPress={() => router.replace('/(auth)/login')}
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
