import { zodResolver } from '@hookform/resolvers/zod';
import * as Localization from 'expo-localization';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppleSignInButton } from '@/components/auth/AppleSignInButton';
import {
  AuthFooter,
  AuthShell,
  AuthTextInput,
  ConsentCheckbox,
  FormBanner,
  GoogleButton,
  OrDivider,
} from '@/components/auth/AuthShell';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { getGoogleOAuthUrl, signInWithApple, signInWithGoogle, signUpWithEmail } from '@/lib/auth';
import { legacyFallback, regionCurrency } from '@/lib/currencies';
import { registerSchema, type RegisterForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { spacing } from '@/theme/tokens';
import { useRouter } from '@/lib/navigation';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleOAuthUrl, setGoogleOAuthUrl] = useState('');
  const [accepted, setAccepted] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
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

  const onSubmit = async (values: RegisterForm) => {
    setFormError('');
    setLoading(true);
    const res = await signUpWithEmail({
      email: values.email,
      password: values.password,
      locale,
      // Eski sürümlerle uyumlu varsayılan (TRY/USD/EUR); asıl öneri (cihaz bölgesinin para birimi)
      // ilk oturumda ana para birimi olarak uygulanır (MainCurrencyBootstrap).
      defaultCurrency: legacyFallback(
        regionCurrency(Localization.getLocales()[0]?.currencyCode) ?? 'TRY'
      ),
    });
    setLoading(false);
    if (!res.success) {
      setFormError(t(res.errorKey));
      return;
    }
    if (res.requiresVerification) {
      // Email confirmation açık → 8 haneli kod ekranına yönlendir (e-postayı param geçir).
      router.replace({
        pathname: '/(auth)/verify-email-otp',
        params: { email: values.email },
      });
    }
    // requiresVerification false → confirm-email kapalı, auto-login → root guard tabs'a yönlendirir
  };

  const onGoogleSignIn = async () => {
    setFormError('');
    // Buton zaten disabled; yine de savunma amaçlı (hukuki: onay olmadan kayıt başlamaz).
    if (!accepted) {
      setFormError(t('signUp.consentRequired'));
      return;
    }
    if (Platform.OS === 'web' && googleOAuthUrl) {
      window.location.href = googleOAuthUrl;
      return;
    }
    setGoogleLoading(true);
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    // Kullanıcı tarayıcıyı kendisi kapattıysa (cancelled) hata gösterme — sessizce kayıt ekranında kal.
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
    <AuthShell title={t('auth.register.title')} subtitle={t('auth.register.subtitle')}>
      <FormBanner tone="error" message={formError} />

      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, onBlur, value } }) => (
          <AuthTextInput
            label={t('auth.register.emailLabel')}
            placeholder={t('auth.register.emailPlaceholder')}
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
            label={t('auth.register.passwordLabel')}
            placeholder={t('auth.register.passwordPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password-new"
            textContentType="newPassword"
            hint={t('auth.register.passwordHint')}
            error={errors.password?.message ? t(errors.password.message) : undefined}
          />
        )}
      />

      <Controller
        control={control}
        name="confirmPassword"
        render={({ field: { onChange, onBlur, value } }) => (
          <AuthTextInput
            label={t('auth.register.confirmPasswordLabel')}
            placeholder={t('auth.register.confirmPasswordPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            secureTextEntry
            autoCapitalize="none"
            error={errors.confirmPassword?.message ? t(errors.confirmPassword.message) : undefined}
          />
        )}
      />

      <View style={styles.consent}>
        <ConsentCheckbox
          value={accepted}
          onValueChange={setAccepted}
          accessibilityLabel={t('signUp.consentTerms')}
        />
        <Text variant="labelMd" color="onSurfaceVariant" style={styles.consentText}>
          {t('signUp.consentPrefix')}
          <Text
            variant="labelMd"
            color="onSurface"
            style={styles.link}
            accessibilityRole="link"
            onPress={() => router.push('/terms')}
          >
            {t('signUp.consentTerms')}
          </Text>
          {t('signUp.consentAnd')}
          <Text
            variant="labelMd"
            color="onSurface"
            style={styles.link}
            accessibilityRole="link"
            onPress={() => router.push('/privacy')}
          >
            {t('signUp.consentPrivacy')}
          </Text>
          {t('signUp.consentSuffix')}
        </Text>
      </View>

      {!isOnline ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.centerText}>
          {t('auth.offlineLoginUnavailable')}
        </Text>
      ) : null}

      <Button
        label={t('auth.register.submit')}
        loading={loading}
        disabled={!accepted || !isOnline || googleLoading}
        onPress={handleSubmit(onSubmit)}
      />

      <OrDivider label={t('auth.or')} />

      <View style={styles.googleGroup}>
        <GoogleButton
          label={t('auth.continueWithGoogle')}
          // Şartlar kabul edilmeden Google ile KAYIT da başlamamalı (e-posta kaydıyla birebir
          // aynı kural). Web'de href doğrudan gezinir → kabul edilmeden href verilmez.
          href={Platform.OS === 'web' && accepted ? googleOAuthUrl : undefined}
          loading={googleLoading}
          disabled={!accepted || !isOnline || loading}
          onPress={onGoogleSignIn}
        />

        <AppleSignInButton
          disabled={!accepted || !isOnline || loading || googleLoading}
          onPress={onAppleSignIn}
        />
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.centerText}>
          {t('signUp.googleContinueHint')}
        </Text>
      </View>

      <AuthFooter
        prompt={t('auth.register.haveAccount')}
        action={t('auth.register.signIn')}
        onPress={() => router.push('/(auth)/login')}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  consent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  consentText: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    lineHeight: 20,
  },
  link: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  centerText: {
    textAlign: 'center',
  },
  googleGroup: {
    gap: spacing.sm,
  },
});
