import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBannerDock } from '@/components/ads/AdBanner';
import { PreferencePicker, type PreferenceOption } from '@/components/settings/PreferencePicker';
import { ProfileCard } from '@/components/settings/ProfileCard';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { SettingsToggle } from '@/components/settings/SettingsToggle';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SyncStatusIndicator } from '@/components/ui/SyncStatusIndicator';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { usePasswordStatus } from '@/hooks/useAuthCapabilities';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { getConsentReady, showAdPrivacyOptions } from '@/lib/adsConsent';
import { signOut } from '@/lib/auth';
import { authenticate, canUseBiometric } from '@/lib/biometric';
import { clearLocalSecurityForUser } from '@/lib/lockSecurity';
import { useAppStore, type Locale, type ThemeMode } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLockStore } from '@/stores/useLockStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

type PickerKind = 'language' | 'currency' | 'theme' | null;

/** Yüzen alt menü (CustomTabBar) + sabit banner (AdBannerDock, ~60pt) için içerik altı payı. */
const TAB_BAR_CLEARANCE = 96;
const BANNER_CLEARANCE = 64;

/**
 * Ayarlar ekranı (Part 10). Profil + tercihler (dil/para birimi/tema) + güvenlik (kilit/biyometrik)
 * + veri (kategoriler/tekrarlayan/dışa aktar) + sürüm + çıkış. Tasarım: DESIGN.md token'larıyla
 * sistem-içi (HTML yok). Veri katmanı değişmez — sadece mevcut hook/mutation'lar.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors, mode, setMode } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);

  const { data: profile } = useProfile();
  const { data: categories = [] } = useCategories();
  const updateProfile = useUpdateProfile();

  const { data: hasPassword = false } = usePasswordStatus();
  // 'email' identity varsa hesabın zaten bir şifresi vardır → "Şifre Değiştir".
  // Yoksa (yalnızca Google OAuth) hesabın şifresi yok → "Şifre Oluştur".

  const [picker, setPicker] = useState<PickerKind>(null);
  const [signingOut, setSigningOut] = useState(false);

  const currency: Currency = profile?.defaultCurrency ?? 'TRY';
  const defaultsCount = categories.filter((c) => c.isDefault).length;
  const customCount = categories.length - defaultsCount;
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const languageOptions: PreferenceOption<Locale>[] = [
    { value: 'tr', label: t('settings.languageTr') },
    { value: 'en', label: t('settings.languageEn') },
  ];
  const currencyOptions: PreferenceOption<Currency>[] = [
    { value: 'TRY', label: t('settings.currencyTry') },
    { value: 'USD', label: t('settings.currencyUsd') },
    { value: 'EUR', label: t('settings.currencyEur') },
  ];
  const themeOptions: PreferenceOption<ThemeMode>[] = [
    { value: 'light', label: t('settings.themeLight') },
    { value: 'dark', label: t('settings.themeDark') },
  ];

  // "Reklam Tercihleri" satırı YALNIZCA UMP privacy options'ın gerekli olduğu bölgelerde (EU/UK)
  // gösterilir. Gerekli olmayan bölgede kullanıcı bir şey kaçırmaz — o bölgede tercih yok.
  const [showAdPreferencesRow, setShowAdPreferencesRow] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let mounted = true;
    void (async () => {
      // Açılıştaki consent akışını bekle ve sonucundan BESLEN: ayrı bir sorgu yapılmaz
      // (tek paylaşılan promise). Aksi halde consent bitmeden `false` okunup satır bu mount
      // boyunca gizli kalıyordu (bkz. lib/adsConsent.ts → getConsentReady).
      const { privacyOptionsRequired } = await getConsentReady();
      if (mounted) setShowAdPreferencesRow(privacyOptionsRequired);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const onAdPreferences = () => {
    void (async () => {
      const shown = await showAdPrivacyOptions();
      if (!shown) {
        Alert.alert(t('settings.adPreferencesUnavailable'));
      }
    })();
  };

  const onSignOut = () => {
    const confirmSignOut = () => {
      if (signingOut) return;
      setSigningOut(true);
      void (async () => {
        try {
          await signOut();
          router.replace('/(auth)/login');
        } catch {
          setSigningOut(false);
          Alert.alert(t('settings.signOutFailed'));
        }
      })();
    };

    if (Platform.OS === 'web') {
      if (window.confirm(t('settings.signOutConfirmTitle'))) {
        confirmSignOut();
      }
      return;
    }

    Alert.alert(t('settings.signOutConfirmTitle'), undefined, [
      { text: t('settings.signOutCancel'), style: 'cancel' },
      {
        text: t('settings.signOutConfirmAction'),
        style: 'destructive',
        onPress: confirmSignOut,
      },
    ]);
  };

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={{
          paddingBottom: insets.bottom + TAB_BAR_CLEARANCE + BANNER_CLEARANCE,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader back={false} title={t('settings.title')} subtitle={t('settings.subtitle')} />

        <View style={styles.content}>
          <ProfileCard
            name={profile?.fullName ?? ''}
            email={profile?.email ?? ''}
            onPress={() => router.push('/profile-edit')}
          />

          <SettingsSection title={t('settings.sections.preferences')}>
            <SettingsRow
              icon="globe"
              label={t('settings.language')}
              value={locale === 'tr' ? t('settings.languageTr') : t('settings.languageEn')}
              onPress={() => setPicker('language')}
            />
            <SettingsRow
              icon="dollar-sign"
              label={t('settings.currency')}
              description={t('settings.currencyDescription')}
              value={currency}
              onPress={() => setPicker('currency')}
            />
            <SettingsRow
              icon="sun"
              label={t('settings.theme')}
              value={mode === 'dark' ? t('settings.themeDark') : t('settings.themeLight')}
              onPress={() => setPicker('theme')}
            />
          </SettingsSection>

          <SecuritySection />

          <SettingsSection title={t('settings.sections.data')}>
            <SettingsRow
              icon="tag"
              label={t('settings.categories')}
              value={t('settings.categoriesSubtitle', {
                defaults: defaultsCount,
                custom: customCount,
              })}
              onPress={() => router.push('/categories')}
            />
            <SettingsRow
              icon="repeat"
              label={t('settings.recurringTransactions')}
              onPress={() => router.push('/recurring-rules')}
            />
            <SettingsRow
              icon="credit-card"
              label={t('settings.subscriptions')}
              onPress={() => router.push('/subscriptions')}
            />
            <SettingsRow
              icon="download"
              label={t('settings.exportData')}
              onPress={() => router.push('/export')}
            />
          </SettingsSection>

          <SyncStatusIndicator />

          <SettingsSection title={t('settings.sections.about')}>
            <SettingsRow
              icon="shield"
              label={t('settings.privacyPolicy')}
              onPress={() => router.push('/privacy')}
            />
            <SettingsRow
              icon="file-text"
              label={t('settings.termsOfService')}
              onPress={() => router.push('/terms')}
            />
            {Platform.OS !== 'web' && showAdPreferencesRow && (
              <SettingsRow icon="settings" label={t('settings.adPreferences')} onPress={onAdPreferences} />
            )}
            <SettingsRow icon="info" label={t('settings.version')} value={version} showChevron={false} />
          </SettingsSection>

          <SettingsSection title={t('settings.sections.account')}>
            <SettingsRow
              icon="key"
              label={hasPassword ? t('settings.changePassword') : t('settings.setPassword')}
              onPress={() =>
                router.push({
                  pathname: '/set-password',
                  params: { mode: hasPassword ? 'change' : 'create' },
                })
              }
            />
          </SettingsSection>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: signingOut, busy: signingOut }}
            disabled={signingOut}
            onPress={onSignOut}
            style={({ pressed }) => [
              styles.signOut,
              {
                backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLowest,
              },
              signingOut && styles.busy,
            ]}
          >
            <Icon name="log-out" size={18} color={colors.tertiary} strokeWidth={1.9} />
            <Text variant="bodyLg" color="tertiary" style={styles.signOutLabel}>
              {signingOut ? t('common.loading') : t('settings.signOut')}
            </Text>
          </Pressable>

          <SettingsSection title={t('settings.dangerZone')}>
            <SettingsRow
              icon="trash-2"
              label={t('settings.deleteAccount')}
              danger
              onPress={() => router.push('/delete-account')}
            />
          </SettingsSection>
        </View>
      </ScrollView>

      {/* Banner: tab bar'ın üstünde sabit (scroll dışında). */}
      <AdBannerDock />

      <PreferencePicker
        visible={picker === 'language'}
        title={t('settings.language')}
        options={languageOptions}
        selectedValue={locale}
        onSelect={(v) => setLocale(v)}
        onClose={() => setPicker(null)}
      />
      <PreferencePicker
        visible={picker === 'currency'}
        title={t('settings.currency')}
        description={t('settings.currencyDescription')}
        options={currencyOptions}
        selectedValue={currency}
        onSelect={(v) => updateProfile.mutate({ defaultCurrency: v })}
        onClose={() => setPicker(null)}
      />
      <PreferencePicker
        visible={picker === 'theme'}
        title={t('settings.theme')}
        options={themeOptions}
        selectedValue={mode}
        onSelect={(v) => setMode(v)}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

/** Güvenlik bölümü: App Lock + Biyometrik toggle'ları (Part 3 mantığı dashboard'dan taşındı). */
function SecuritySection() {
  const { t } = useTranslation();
  const router = useRouter();

  const lockEnabled = useLockStore((s) => s.lockEnabled);
  const biometricEnabled = useLockStore((s) => s.biometricEnabled);
  const setLockEnabled = useLockStore((s) => s.setLockEnabled);
  const setBiometricEnabled = useLockStore((s) => s.setBiometricEnabled);

  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void canUseBiometric().then((ok) => {
      if (active) {
        setBioAvailable(ok);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const onToggleLock = (next: boolean) => {
    if (next) {
      router.push('/pin-setup');
      return;
    }
    Alert.alert(t('settings.lockDisableConfirmTitle'), t('settings.lockDisableConfirmMessage'), [
      { text: t('settings.lockDisableCancel'), style: 'cancel' },
      {
        text: t('settings.lockDisableConfirmAction'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              // Kilidi kapatmak = tüm yerel güvenlik kayıtlarını silmek. Tek helper
              // kullanılır ki üç akış (buradaki, PIN'i unuttum, hesap silme) ayrışmasın.
              const userId = useAuthStore.getState().session?.user?.id ?? null;
              if (userId) {
                await clearLocalSecurityForUser(userId);
              }
              await setLockEnabled(false);
              await setBiometricEnabled(false);
            } catch {
              // Kalıcılaştırılamadıysa UI'da "kapalı" GÖSTERME — kilit hâlâ aktif olabilir.
              Alert.alert(t('settings.lockSaveFailedTitle'), t('settings.lockSaveFailedMessage'));
            }
          })();
        },
      },
    ]);
  };

  const onToggleBiometric = (next: boolean) => {
    void (async () => {
      if (!next) {
        try {
          await setBiometricEnabled(false);
        } catch {
          Alert.alert(t('settings.lockSaveFailedTitle'), t('settings.lockSaveFailedMessage'));
        }
        return;
      }
      const result = await authenticate(t('lock.biometricPrompt'), t('settings.lockDisableCancel'));
      if (!result.success) {
        // Kullanıcı iptali sessiz; gerçek başarısızlıkta bilgilendir.
        if (result.failure === 'unavailable') {
          Alert.alert(t('settings.biometricUnavailableTitle'), t('settings.biometricUnavailable'));
        } else if (result.failure === 'lockout') {
          Alert.alert(t('settings.biometricUnavailableTitle'), t('settings.biometricLockedOut'));
        }
        return;
      }
      try {
        await setBiometricEnabled(true);
      } catch {
        Alert.alert(t('settings.lockSaveFailedTitle'), t('settings.lockSaveFailedMessage'));
      }
    })();
  };

  const biometricHint = useMemo(() => {
    // Class 2 (weak) biyometri kabul edildiği için "yeterince güvenli değil" durumu YOK;
    // toggle yalnızca gerçekten biyometri kurulu değilse kapalı kalır.
    if (!bioAvailable) return t('settings.biometricUnavailable');
    if (!lockEnabled) return t('settings.biometricRequiresLock');
    return undefined;
  }, [bioAvailable, lockEnabled, t]);

  return (
    <SettingsSection title={t('settings.sections.security')}>
      <SettingsToggle
        icon="lock"
        label={t('settings.appLock')}
        value={lockEnabled}
        onValueChange={onToggleLock}
      />
      <SettingsToggle
        icon="shield"
        label={t('settings.biometric')}
        value={biometricEnabled}
        onValueChange={onToggleBiometric}
        disabled={!lockEnabled || !bioAvailable}
        hint={biometricHint}
      />
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: 22,
  },
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 56,
    borderRadius: 9999,
    paddingHorizontal: spacing.xl,
  },
  signOutLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  busy: {
    opacity: 0.6,
  },
});
