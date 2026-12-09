import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppleSignInButton } from '@/components/auth/AppleSignInButton';
import {
  AuthFooter,
  AuthLink,
  AuthShell,
  AuthTextInput,
  FormBanner,
  GoogleButton,
  OrDivider,
} from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import {
  getGoogleOAuthUrl,
  resendSignupOtp,
  signInWithEmail,
  signInWithApple,
  signInWithGoogle,
} from '@/lib/auth';
import { loginSchema, type LoginForm } from '@/lib/validation';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useRouter } from '@/lib/navigation';
import { spacing } from '@/theme/tokens';

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleOAuthUrl, setGoogleOAuthUrl] = useState('');

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let active = true;
    void getGoogleOAuthUrl().then((res) => {
      if (active && res.success) {
        setGoogleOAuthUrl(res.url);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (values: LoginForm) => {
    setFormError('');
    setLoading(true);
    const res = await signInWithEmail(values);
    if (!res.success) {
      // E-posta doğrulanmamışsa: yeni kod gönder + doğrulama ekranına yönlendir.
      if (res.errorKey === 'errors.auth.emailNotConfirmed') {
        // Gönderim SONUCU kontrol edilmeli: başarısızsa (rate limit vb.) kullanıcıyı kod
        // beklediği boş bir ekranda bırakma — hatayı burada göster, OTP ekranına GEÇME.
        const resend = await resendSignupOtp({ email: values.email });
        setLoading(false);
        if (!resend.success) {
          setFormError(t(resend.errorKey));
          return;
        }
        router.replace({
          pathname: '/(auth)/verify-email-otp',
          params: { email: values.email },
        });
        return;
      }
      setLoading(false);
      setFormError(t(res.errorKey));
      return;
    }
    setLoading(false);
    // success → root layout auth guard yönlendirir
  };

  const onGoogleSignIn = async () => {
    setFormError('');
    if (Platform.OS === 'web' && googleOAuthUrl) {
      window.location.href = googleOAuthUrl;
      return;
    }
    setGoogleLoading(true);
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    // Kullanıcı tarayıcıyı kendisi kapattıysa (cancelled) hata gösterme — sessizce login'de kal.
    if (!res.success && !res.cancelled) {
      setFormError(t(res.errorKey));
    }
  };

  const onAppleSignIn = async () => {
    setFormError('');
    setGoogleLoading(true);
    const res = await signInWithApple();
    setGoogleLoading(false);
    if (!res.success && !res.cancelled) {
      setFormError(t(res.errorKey));
    }
  };

  return (
    <AuthShell title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}>
      <FormBanner tone="error" message={formError} />

      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, onBlur, value } }) => (
          <AuthTextInput
            label={t('auth.login.emailLabel')}
            placeholder={t('auth.login.emailPlaceholder')}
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

      <Controller
        control={control}
        name="password"
        render={({ field: { onChange, onBlur, value } }) => (
          <AuthTextInput
            label={t('auth.login.passwordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password"
            textContentType="password"
            error={errors.password?.message ? t(errors.password.message) : undefined}
          />
        )}
      />

      <View style={styles.forgotWrap}>
        <AuthLink
          label={t('auth.login.forgotPassword')}
          onPress={() => router.push('/(auth)/forgot-password')}
        />
      </View>

      {!isOnline ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.offlineHint}>
          {t('auth.offlineLoginUnavailable')}
        </Text>
      ) : null}

      <Button
        label={t('auth.login.submit')}
        loading={loading}
        disabled={!isOnline || googleLoading}
        onPress={handleSubmit(onSubmit)}
      />

      <OrDivider label={t('auth.or')} />

      <View style={styles.socialGroup}>
        <GoogleButton
          label={t('auth.continueWithGoogle')}
          href={Platform.OS === 'web' ? googleOAuthUrl : undefined}
          loading={googleLoading}
          disabled={!isOnline || loading}
          onPress={onGoogleSignIn}
        />

        <AppleSignInButton
          disabled={!isOnline || loading || googleLoading}
          onPress={onAppleSignIn}
        />

        {/* Google/Apple ile devam etmek yeni hesap da açabilir; kayıttaki onayın karşılığı. */}
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.consentText}>
          {t('auth.login.socialConsentPrefix')}
          <Text
            variant="labelSm"
            color="onSurface"
            style={styles.link}
            accessibilityRole="link"
            onPress={() => router.push('/terms')}
          >
            {t('auth.login.socialConsentTerms')}
          </Text>
          {t('auth.login.socialConsentAnd')}
          <Text
            variant="labelSm"
            color="onSurface"
            style={styles.link}
            accessibilityRole="link"
            onPress={() => router.push('/privacy')}
          >
            {t('auth.login.socialConsentPrivacy')}
          </Text>
          {t('auth.login.socialConsentSuffix')}
        </Text>
      </View>

      <AuthFooter
        prompt={t('auth.login.noAccount')}
        action={t('auth.login.signUp')}
        onPress={() => router.push('/(auth)/register')}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  forgotWrap: {
    alignSelf: 'flex-end',
    marginTop: -6,
  },
  offlineHint: {
    textAlign: 'center',
  },
  socialGroup: {
    gap: spacing.sm,
  },
  consentText: {
    textAlign: 'center',
  },
  link: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
});
