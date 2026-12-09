import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';

import { useTabAdBand } from '@/components/ads/AdBanner';
import { PreferencePicker, type PreferenceOption } from '@/components/settings/PreferencePicker';
import { SettingsHero } from '@/components/settings/SettingsHero';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { SettingsSection } from '@/components/settings/SettingsSection';
import { SettingsToggle } from '@/components/settings/SettingsToggle';
import { useSecuritySettings } from '@/components/settings/useSecuritySettings';
import { HeroScreen } from '@/components/ui/HeroScreen';
import { SyncStatusIndicator } from '@/components/ui/SyncStatusIndicator';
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
import { useTheme } from '@/theme/useTheme';
import { isSubscription, type Currency } from '@/types';
import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { useMainCurrency, useSetMainCurrency } from '@/hooks/useMainCurrency';
import { useIsPremium } from '@/stores/usePremiumStore';
import { useRouter } from '@/lib/navigation';

type PickerKind = 'language' | 'currency' | 'theme' | null;

/**
 * Ayarlar ekranı: mürekkep hero = soldan hizalı başlık, kompakt profil satırı ve tek marka bloğu
 * Premium satırı; kâğıt sayfa = gruplu listeler (Tercihler, Finans, Veri, Güvenlik, Hakkında),
 * en sonda çıkış ve hesabı silme. Veri katmanı ve tüm eylemler değişmez.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const { mode, setMode } = useTheme();
  const router = useRouter();
  const premium = useIsPremium();
  const ad = useTabAdBand();

  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const remindersEnabled = useAppStore((s) => s.dailyExpenseRemindersEnabled);
  const remindersUserId = useAppStore((s) => s.remindersUserId);
  const sessionUserId = useAuthStore((s) => s.session?.user?.id ?? null);
  const authEmail = useAuthStore((s) => s.user?.email ?? '');

  const { data: profile } = useProfile();
  const { data: categories } = useCategories();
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

  // Sayılar yalnızca veri zaten önbellekteyse gösterilir (yüklenirken boş kalır).
  const count = (n: number | undefined) => (n === undefined ? undefined : String(n));
  const accountsCount = count(accounts?.filter((a) => !a.archivedAt).length);
  const subscriptionsCount = count(subscriptions?.length);
  const recurringCount = count(recurringRules?.filter((r) => !isSubscription(r)).length);
  const categoriesCount = count(categories?.length);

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

  return (
    <HeroScreen
      hero={
        <SettingsHero
          name={profile?.fullName ?? ''}
          email={email}
          onEditProfile={() => router.push('/profile-edit')}
          premiumActive={premium}
          onOpenPremium={() => router.push('/premium')}
        />
      }
      gap={24}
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
      <SyncStatusIndicator />

      <SettingsSection variant="list" title={t('settings.sections.preferences')}>
        <SettingsRow
          icon="dollar-sign"
          label={t('settings.currency')}
          value={currency}
          onPress={() => setPicker('currency')}
        />
        <SettingsRow
          icon={mode === 'dark' ? 'moon' : 'sun'}
          label={t('settings.theme')}
          value={themeLabel}
          onPress={() => setPicker('theme')}
        />
        <SettingsRow
          icon="globe"
          label={t('settings.language')}
          value={languageLabel}
          onPress={() => setPicker('language')}
        />
        <SettingsRow
          icon="bell"
          label={t('reminders.title')}
          value={remindersOn ? statusOn : statusOff}
          onPress={() => router.push('/reminders')}
        />
      </SettingsSection>

      <SettingsSection variant="list" title={t('settings.sections.finance')}>
        <SettingsRow
          icon="wallet"
          label={t('accounts.title')}
          value={accountsCount}
          onPress={() => router.push('/accounts')}
        />
        <SettingsRow icon="calendar" label={t('settings.planning')} onPress={() => router.push('/planning')} />
        <SettingsRow
          icon="credit-card"
          label={t('settings.subscriptions')}
          value={subscriptionsCount}
          onPress={() => router.push('/subscriptions')}
        />
        <SettingsRow
          icon="repeat"
          label={t('settings.recurringTransactions')}
          value={recurringCount}
          onPress={() => router.push('/recurring-rules')}
        />
        <SettingsRow icon="users" label={t('debts.title')} onPress={() => router.push('/debts')} />
        <SettingsRow
          icon="tag"
          label={t('settings.categories')}
          value={categoriesCount}
          onPress={() => router.push('/categories')}
        />
      </SettingsSection>

      <SettingsSection variant="list" title={t('settings.sections.data')}>
        <SettingsRow
          icon="file-spreadsheet"
          label={t('settings.importData')}
          value={t('settings.importFormats')}
          onPress={() => router.push('/import')}
        />
        <SettingsRow
          icon="download"
          label={t('settings.exportData')}
          value={t('settings.exportFormats', { defaultValue: 'CSV · PDF' })}
          onPress={() => router.push('/export')}
        />
      </SettingsSection>

      {/* GÜVENLİK — bu telefondaki uygulama kilidi (yerel PIN + biyometri) ve hesabın giriş şifresi. */}
      <SettingsSection variant="list" title={t('settings.sections.security')}>
        <SettingsToggle
          icon="lock"
          label={t('settings.appLock')}
          hint={t('settings.appLockHint', { defaultValue: 'Açılışta 6 haneli PIN sorar' })}
          value={security.lockEnabled}
          onValueChange={security.onToggleLock}
        />
        <SettingsToggle
          icon="scan-face"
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
          onPress={() =>
            router.push({
              pathname: '/set-password',
              params: { mode: hasPassword ? 'change' : 'create' },
            })
          }
        />
      </SettingsSection>

      <SettingsSection variant="list" title={t('settings.sections.about')}>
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

      <SettingsSection variant="list">
        <SettingsRow
          icon="log-out"
          label={signingOut ? t('common.loading') : t('settings.signOut')}
          onPress={onSignOut}
          busy={signingOut}
          showChevron={false}
        />
        <SettingsRow
          icon="trash-2"
          label={t('settings.deleteAccount')}
          danger
          onPress={() => router.push('/delete-account')}
        />
      </SettingsSection>
    </HeroScreen>
  );
}
