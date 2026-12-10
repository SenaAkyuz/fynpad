import { Appearance } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import i18n from '@/locales/i18n';
import { secureStorage, storage } from '@/lib/storage';
import { isSupportedCurrency } from '@/lib/currencies';
import type { ViewCurrency } from '@/lib/currencyScope';
import type { Currency } from '@/types';

export type ThemeMode = 'light' | 'dark';
export type Locale = 'tr' | 'en';

/**
 * Günlük harcama hatırlatma tercihi KULLANICIYA ÖZELDİR (useLockStore'daki `lock.*.<userId>`
 * deseninin aynısı): SecureStore key'i `fynpad.reminders.daily.<userId>`. Global `app` persist
 * blob'unda tutulduğunda A hesabında kapatmak B hesabında da kapalı gösteriyordu.
 */
const dailyRemindersKey = (userId: string) => `reminders.daily.${userId}`;
/** Ana para biriminin cihazdaki kopyası (sunucu sütunu yokken / çevrimdışıyken de geçerli). */
const mainCurrencyKey = (userId: string) => `main.currency.${userId}`;

export type { ViewCurrency };

export type AppState = {
  themeMode: ThemeMode;
  locale: Locale;
  dailyExpenseRemindersEnabled: boolean;
  /** tercihin ait olduğu kullanıcı (null = oturum yok / henüz hydrate edilmedi) */
  remindersUserId: string | null;
  /** Ana para birimi (cihaz kopyası). Okumak için useMainCurrency() kullanın. */
  mainCurrency: Currency | null;
  /** mainCurrency'nin ait olduğu kullanıcı; hydrate bitince oturumdaki kullanıcıya eşit olur. */
  mainCurrencyUserId: string | null;
  /**
   * Özet ekranlarında seçili görünüm (oturumluk, kalıcı değil). null → ana para birimi.
   * Ana para birimini DEĞİŞTİRMEZ; yalnızca hangi toplamın gösterildiğini seçer.
   */
  viewCurrency: ViewCurrency | null;
  /**
   * UMP consent kararı reklam isteğine izin veriyor mu (bkz. lib/adsConsent → getConsentReady).
   * Başlangıç `false`: consent daha bilinmiyorsa HİÇBİR reklam (SDK init, banner, interstitial)
   * başlatılmaz. Persist EDİLMEZ — her açılışta consent akışından yeniden türetilir.
   */
  adsAllowed: boolean;
  /**
   * Cihaz içi tanıma olmayan telefonda sesin Apple/Google tanıma hizmetine gönderilmesine verilen
   * onay (bu cihazda kalıcı). Varsayılan false: onay olmadan ses telefondan çıkmaz.
   */
  voiceNetworkConsent: boolean;
  /** persist rehydrate tamamlandı mı (splash'i tutmak için) */
  hydrated: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setLocale: (locale: Locale) => void;
  /**
   * Aktif kullanıcının anahtarına yazar. Oturum yoksa yalnızca bellekte kalır.
   * Diske YAZILAMAZSA bellekteki değeri geri alır ve `false` döner — çağıran taraf
   * kullanıcıya hata göstermeli (bkz. app/reminders.tsx).
   */
  setDailyExpenseRemindersEnabled: (enabled: boolean) => Promise<boolean>;
  /** userId ile hydrate: null (çıkış) ise varsayılana döner. */
  hydrateDailyReminders: (userId: string | null) => Promise<void>;
  setMainCurrencyLocal: (currency: Currency) => Promise<void>;
  hydrateMainCurrency: (userId: string | null) => Promise<void>;
  setViewCurrency: (view: ViewCurrency | null) => void;
  setAdsAllowed: (allowed: boolean) => void;
  setVoiceNetworkConsent: (consent: boolean) => void;
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // İlk açılışta (kayıtlı tercih yok) cihazın temasıyla başla; kayıtlı tercih varsa o geri yüklenir.
      themeMode: Appearance.getColorScheme() === 'dark' ? 'dark' : 'light',
      locale: (i18n.language as Locale) ?? 'en',
      dailyExpenseRemindersEnabled: false,
      remindersUserId: null,
      mainCurrency: null,
      mainCurrencyUserId: null,
      viewCurrency: null,
      adsAllowed: false,
      voiceNetworkConsent: false,
      hydrated: false,
      setThemeMode: (themeMode) => set({ themeMode }),
      setAdsAllowed: (adsAllowed) => set({ adsAllowed }),
      setVoiceNetworkConsent: (voiceNetworkConsent) => set({ voiceNetworkConsent }),
      setLocale: (locale) => {
        set({ locale });
        void i18n.changeLanguage(locale);
      },
      setDailyExpenseRemindersEnabled: async (dailyExpenseRemindersEnabled) => {
        const previous = get().dailyExpenseRemindersEnabled;
        set({ dailyExpenseRemindersEnabled });
        const { remindersUserId } = get();
        if (!remindersUserId) {
          return true;
        }
        // `storage` yazma hatalarını YUTUYOR: disk yazımı sessizce başarısız olunca UI
        // "açık" gösteriyor, uygulama yeniden açılınca tercih kapalı dönüyordu. Bu tek
        // çağrı için hata bildiren + geri okuyup doğrulayan varyant kullanılır
        // (genel `storage` davranışı değişmeden — bkz. lib/storage.ts).
        try {
          await secureStorage.setItem(
            dailyRemindersKey(remindersUserId),
            dailyExpenseRemindersEnabled ? '1' : '0'
          );
          return true;
        } catch (e) {
          if (__DEV__) console.warn('[FynPad/app] reminder preference write failed:', e);
          // UI gerçeği yansıtsın: diske yazılamadıysa görünen değeri geri al.
          set({ dailyExpenseRemindersEnabled: previous });
          return false;
        }
      },
      hydrateDailyReminders: async (userId) => {
        if (!userId) {
          set({ remindersUserId: null, dailyExpenseRemindersEnabled: false });
          return;
        }
        const value = await storage.getItem(dailyRemindersKey(userId));
        set({ remindersUserId: userId, dailyExpenseRemindersEnabled: value === '1' });
      },
      setMainCurrencyLocal: async (mainCurrency) => {
        const { mainCurrencyUserId } = get();
        set({ mainCurrency, viewCurrency: null });
        if (mainCurrencyUserId) {
          await secureStorage.setItem(mainCurrencyKey(mainCurrencyUserId), mainCurrency);
        }
      },
      hydrateMainCurrency: async (userId) => {
        if (!userId) {
          set({ mainCurrencyUserId: null, mainCurrency: null, viewCurrency: null });
          return;
        }
        const stored = await storage.getItem(mainCurrencyKey(userId));
        const mainCurrency: Currency | null = stored && isSupportedCurrency(stored) ? stored : null;
        set({ mainCurrencyUserId: userId, mainCurrency, viewCurrency: null });
      },
      setViewCurrency: (viewCurrency) => set({ viewCurrency }),
    }),
    {
      name: 'app', // SecureStore key → fynpad.app
      storage: createJSONStorage(() => storage),
      // dailyExpenseRemindersEnabled BURADA YOK: kullanıcıya özel (yukarıdaki
      // `reminders.daily.<userId>` anahtarı). Global blob'da tutulursa hesaplar arası sızar.
      partialize: (state) => ({
        themeMode: state.themeMode,
        locale: state.locale,
        voiceNetworkConsent: state.voiceNetworkConsent,
      }),
      onRehydrateStorage: () => (state) => {
        // restore edilen dili i18n'e uygula, sonra hydrated işaretle
        if (state?.locale) {
          void i18n.changeLanguage(state.locale);
        }
        // geriye dönük uyumluluk: eski 'system' kaydını Light'a normalize et + geri yaz
        if ((state?.themeMode as string) === 'system') {
          useAppStore.setState({ themeMode: 'light', hydrated: true });
          return;
        }
        useAppStore.setState({ hydrated: true });
      },
    }
  )
);
