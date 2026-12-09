import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTabAdBand } from '@/components/ads/AdBanner';
import { ManageGrid, type ManageItem } from '@/components/settings/ManageGrid';
import { PreferencePicker, type PreferenceOption } from '@/components/settings/PreferencePicker';
import { SettingsHero, type HeroStatusTile } from '@/components/settings/SettingsHero';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { SettingsToggle } from '@/components/settings/SettingsToggle';
import { useSecuritySettings } from '@/components/settings/useSecuritySettings';
import { HeroScreen } from '@/components/ui/HeroScreen';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { SyncStatusIndicator } from '@/components/ui/SyncStatusIndicator';
import { Text } from '@/components/ui/Text';
import { useAccounts } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { usePasswordStatus } from '@/hooks/useAuthCapabilities';
import { useProfile } from '@/hooks/useProfile';
import { useRecurringRules } from '@/hooks/useRecurringRules';
import { useSubscriptions } from '@/hooks/useSubscriptions';
import { getConsentReady, showAdPrivacyOptions } from '@/lib/adsConsent';
import { signOut } from '@/lib/auth';
import { useAppStore, type Locale, type ThemeMode } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { getTone } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { isSubscription, type Currency } from '@/types';
import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { useMainCurrency, useSetMainCurrency } from '@/hooks/useMainCurrency';
import { useIsPremium } from '@/stores/usePremiumStore';
import { useRouter } from '@/lib/navigation';

type PickerKind = 'language' | 'currency' | 'theme' | null;

/**
 * Ayarlar ekranı (ana sayfa dili): koyu hero = profil + 2×2 hızlı durum karosu (para birimi,
 * tema, dil, kilit); kâğıt sayfa = "Yönet" ızgarası, Güvenlik (bu telefondaki uygulama kilidi),
 * Hesap (giriş şifresi), Tercihler, Hakkında, çıkış ve tehlikeli alan. Veri katmanı değişmez.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { mode, setMode, resolved } = useTheme();
  const router = useRouter();
  const premium = useIsPremium();
  const ad = useTabAdBand();
  const dark = resolved === 'dark';

  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const remindersEnabled = useAppStore((s) => s.dailyExpenseRemindersEnabled);
  const remindersUserId = useAppStore((s) => s.remindersUserId);
  const sessionUserId = useAuthStore((s) => s.session?.user?.id ?? null);
  const authEmail = useAuthStore((s) => s.user?.email ?? '');

  const { data: profile } = useProfile();
  const { data: categories = [] } = useCategories();
  const { data: accounts } = useAccounts();
  const { data: subscriptions } = useSubscriptions();
  const { data: recurringRules } = useRecurringRules();

  const { data: hasPassword = false } = usePasswordStatus();
  // 'email' identity varsa hesabın zaten bir şifresi vardır → "Şifre Değiştir".
  // Yoksa (yalnızca Google OAuth) hesabın şifresi yok → "Şifre Oluştur".

  const security = useSecuritySettings();

  const [picker, setPicker] = useState<PickerKind>(null);
  const [signingOut, setSigningOut] = useState(false);

  // Tek para birimi tercihi: ana para birimi (yeni kayıtlar + toplamlar). Kayıtları değiştirmez.
  const currency: Currency = useMainCurrency();
  const setMainCurrency = useSetMainCurrency();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const email = profile?.email || authEmail;
  const remindersOn = remindersEnabled && !!sessionUserId && remindersUserId === sessionUserId;

  const languageLabel = locale === 'tr' ? t('settings.languageTr') : t('settings.languageEn');
  const themeLabel = mode === 'dark' ? t('settings.themeDark') : t('settings.themeLight');
  const statusOn = t('settings.statusOn', { defaultValue: 'Aktif' });
  const statusOff = t('settings.statusOff', { defaultValue: 'Kapalı' });

  // Diller kendi adlarıyla gösterilir: yanlış dili seçen kullanıcı da kendi dilini tanır.
  const languageOptions: PreferenceOption<Locale>[] = [
    { value: 'tr', label: 'Türkçe' },
    { value: 'en', label: 'English' },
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

  const heroTiles: HeroStatusTile[] = [
    {
      key: 'currency',
      icon: 'dollar-sign',
      label: t('settings.currencyShort', { defaultValue: 'Para birimi' }),
      value: currency,
      onPress: () => setPicker('currency'),
    },
    {
      key: 'theme',
      icon: mode === 'dark' ? 'moon' : 'sun',
      label: t('settings.theme'),
      value: themeLabel,
      onPress: () => setPicker('theme'),
    },
    {
      key: 'language',
      icon: 'globe',
      label: t('settings.language'),
      value: languageLabel,
      onPress: () => setPicker('language'),
    },
    {
      key: 'reminders',
      icon: 'bell',
      label: t('reminders.title'),
      value: remindersOn ? statusOn : statusOff,
      active: remindersOn,
      onPress: () => router.push('/reminders'),
    },
  ];

  const manageItems: ManageItem[] = [
    {
      key: 'accounts',
      icon: 'wallet',
      label: t('accounts.title'),
      value: accounts
        ? t('accounts.count', {
            count: accounts.filter((a) => !a.archivedAt).length,
          })
        : undefined,
      tone: 'lime',
      onPress: () => router.push('/accounts'),
    },
    {
      key: 'planning',
      icon: 'calendar',
      label: t('settings.planning'),
      tone: 'sky',
      onPress: () => router.push('/planning'),
    },
    {
      key: 'debts',
      icon: 'users',
      label: t('debts.title'),
      onPress: () => router.push('/debts'),
    },
    {
      key: 'categories',
      icon: 'tag',
      label: t('settings.categories'),
      value: t('settings.categoriesCount', { count: categories.length, defaultValue: '{{count}} kategori' }),
      tone: 'neutral',
      onPress: () => router.push('/categories'),
    },
    {
      key: 'recurring',
      icon: 'repeat',
      label: t('settings.recurringTransactions'),
      value: recurringRules
        ? t('settings.recurringCount', {
            count: recurringRules.filter((r) => !isSubscription(r)).length,
            defaultValue: '{{count}} kural',
          })
        : undefined,
      onPress: () => router.push('/recurring-rules'),
    },
    {
      key: 'subscriptions',
      icon: 'credit-card',
      label: t('settings.subscriptions'),
      value: subscriptions
        ? t('settings.subscriptionsCount', {
            count: subscriptions.length,
            defaultValue: '{{count}} abonelik',
          })
        : undefined,
      tone: 'sky',
      onPress: () => router.push('/subscriptions'),
    },
    {
      key: 'export',
      icon: 'download',
      label: t('settings.exportData'),
      value: t('settings.exportFormats', { defaultValue: 'CSV · PDF' }),
      tone: 'green',
      onPress: () => router.push('/export'),
    },
    {
      key: 'import',
      icon: 'file-spreadsheet',
      label: t('settings.importData'),
      value: t('settings.importFormats'),
      tone: 'green',
      onPress: () => router.push('/import'),
    },
  ];

  const coral = getTone('coral', dark);

  return (
    <HeroScreen
      hero={
        <SettingsHero
          name={profile?.fullName ?? ''}
          email={email}
          onEditProfile={() => router.push('/profile-edit')}
          tiles={heroTiles}
        />
      }
      bottomPadding={ad.contentPaddingBottom}
      overlay={
        <>
          {/* Reklam bandı: alt menünün üstünde sabit (scroll dışında). */}
          {ad.band}
          <PreferencePicker
            visible={picker === 'language'}
            title={t('settings.language')}
            options={languageOptions}
            selectedValue={locale}
            onSelect={(v) => setLocale(v)}
            onClose={() => setPicker(null)}
          />
          <CurrencyPicker
            visible={picker === 'currency'}
            title={t('settings.currency')}
            value={currency}
            onSelect={setMainCurrency}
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
        </>
      }
    >
      <View style={styles.section}>
        <SectionTitle title={t('settings.sections.manage', { defaultValue: 'Yönet' })} />
        <ManageGrid items={manageItems} />
      </View>

      <SyncStatusIndicator />

      {/* GÜVENLİK — bu telefondaki uygulama kilidi (yerel PIN + biyometri kısayolu). */}
      <SettingsSection title={t('settings.sections.security')}>
        <SettingsToggle
          icon="lock"
          tone={security.lockEnabled ? 'lime' : 'neutral'}
          label={t('settings.appLock')}
          hint={t('settings.appLockHint', { defaultValue: 'Açılışta 6 haneli PIN sorar' })}
          value={security.lockEnabled}
          onValueChange={security.onToggleLock}
        />
        <SettingsToggle
          icon="scan-face"
          tone={security.biometricEnabled ? 'green' : 'neutral'}
          label={security.bioLabel}
          value={security.biometricEnabled}
          onValueChange={security.onToggleBiometric}
          disabled={!security.bioAvailable}
          hint={security.biometricHint}
        />
        {security.lockEnabled ? (
          <SettingsRow
            icon="rotate-ccw"
            label={t('settings.changePin', { defaultValue: "PIN'i değiştir" })}
            onPress={security.onChangePin}
          />
        ) : null}
        <SettingsRow
          icon="key"
          label={hasPassword ? t('settings.changePassword') : t('settings.setPassword')}
          description={t('settings.accountPasswordHint', { defaultValue: 'Giriş yaparken kullanılır' })}
          onPress={() =>
            router.push({
              pathname: '/set-password',
              params: { mode: hasPassword ? 'change' : 'create' },
            })
          }
        />
      </SettingsSection>

      {/* Tercihler (dil / para birimi / tema) hero'daki hızlı kutulardan açılır; burada tekrar edilmez. */}
      <SettingsSection>
        <SettingsRow
          icon="award"
          tone="lime"
          label="MoneyPad Premium"
          value={premium ? t('premium.active') : t('premium.seePlans')}
          onPress={() => router.push('/premium')}
        />
      </SettingsSection>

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

      <View style={styles.section}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: signingOut, busy: signingOut }}
          disabled={signingOut}
          onPress={onSignOut}
          style={({ pressed }) => [
            styles.signOut,
            { backgroundColor: coral.bg },
            pressed && styles.pressed,
            signingOut && styles.busy,
          ]}
        >
          <Icon name="log-out" size={18} color={coral.fg} strokeWidth={2} />
          <Text style={[styles.signOutLabel, { color: coral.fg }]}>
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
    </HeroScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 56,
    borderRadius: 9999,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  signOutLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  pressed: { opacity: 0.8 },
  busy: { opacity: 0.6 },
});
