// crypto polyfill (getRandomValues + subtle.digest) — Supabase PKCE s256 için. En üstte kalmalı.
import '@/lib/cryptoPolyfill';

// LogBox suppress — diğer TÜM import'lardan ÖNCE (özellikle expo-notifications'tan önce)
// çalışmalı; detay için bkz. lib/logbox.ts. Bu import en üstte kalmalı.
import '@/lib/logbox';

import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import mobileAds from 'react-native-google-mobile-ads';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PremiumBootstrap } from '@/components/premium/PremiumBootstrap';
import { MainCurrencyBootstrap } from '@/hooks/useMainCurrency';
import { WidgetBootstrap } from '@/components/widgets/WidgetBootstrap';
import i18n from '@/locales/i18n';
import { LockScreen } from '@/components/screens/LockScreen';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Toast } from '@/components/ui/Toast';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';
import { useCategories } from '@/hooks/useCategories';
import { useForegroundAppOpenAd } from '@/hooks/useForegroundAppOpenAd';
import { usePlanningData } from '@/hooks/usePlanning';
import { useSubscriptions } from '@/hooks/useSubscriptions';
import { transactionsKey } from '@/hooks/useTransactions';
import { AD_UNIT_IDS } from '@/lib/ads';
import { getConsentReady } from '@/lib/adsConsent';
import { categoryLabel } from '@/lib/categories';
import { fontMap } from '@/lib/fonts';
import { startNetworkMonitoring, stopNetworkMonitoring } from '@/lib/networkStatus';
import { clearAppCache } from '@/lib/clearAppCache';
import {
  cancelUserNotifications,
  rescheduleAll,
  syncDailyExpenseReminders,
} from '@/lib/notifications';
import { initAppOpen } from '@/lib/appOpenAd';
import { requestTrackingPermissionIos } from '@/lib/tracking';
import { initInterstitial } from '@/lib/interstitialAd';
import { initRewarded } from '@/lib/rewardedAd';
import { registerMutationDefaults } from '@/lib/offlineMutations';
import { applyOrientationPolicy } from '@/lib/orientation';
import { asyncStoragePersister, queryClient } from '@/lib/queryClient';
import { consumeIntentionalSignOut } from '@/lib/auth';
import { syncPlanningReminders } from '@/lib/planningNotifications';
import { processRecurringRules } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLockStore } from '@/stores/useLockStore';
import { usePlanningPrefsStore } from '@/stores/usePlanningPrefsStore';
import { useToastStore } from '@/stores/useToastStore';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { AlertHost } from '@/components/ui/AlertHost';
import { darkColors, lightColors } from '@/theme/tokens';
import { useEntitlement } from '@/lib/entitlements';
import { usePremiumStore } from '@/stores/usePremiumStore';
import { useRouter } from '@/lib/navigation';

void SplashScreen.preventAutoHideAsync();

// Offline mutation default'larını kaydet (restore edilen paused mutation'lar restart sonrası
// resume edilebilsin — fn serialize edilemediği için merkezi olarak yeniden bağlanır).
registerMutationDefaults(queryClient);

// Foreground'da bildirim geldiğinde banner + listede göster (Part 7).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Oturum varken: abonelikleri yükleyip yenilenme hatırlatmalarını yeniden schedule eder
 * (idempotent) ve bildirime tıklanınca Subscriptions tab'ına yönlendirir. QueryClientProvider
 * içinde render edildiği için react-query hook'larını kullanabilir.
 */
function NotificationsBootstrap() {
  const router = useRouter();
  const { data: subscriptions } = useSubscriptions();

  useEffect(() => {
    if (subscriptions) {
      void rescheduleAll(subscriptions);
    }
  }, [subscriptions]);

  // Bildirim tıklaması: içerikteki `data.type`'a göre yönlendir. Eskiden KOŞULSUZ
  // /subscriptions'a gidiyordu → "harcamalarını ekle" hatırlatması da abonelik ekranını açıyordu.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      const type = data?.type;
      // SAHİPLİK: bildirim başka bir hesap oturumdayken zamanlanmışsa yönlendirme YAPMA.
      // A'nın "harcamanı ekle" hatırlatması B oturumdayken tıklanınca /quick-add açılıyor ve
      // işlem B'nin hesabına yazılabiliyordu. ownerUserId taşımayan ESKİ bildirimlerde
      // mevcut davranış korunur (aşağıdaki tip bazlı yönlendirme).
      const activeUserId = useAuthStore.getState().session?.user?.id;
      if (data?.ownerUserId && data.ownerUserId !== activeUserId) {
        return;
      }
      if (type === 'subscription_renewal') {
        router.navigate('/subscriptions');
      } else if (type === 'planning_payment') {
        router.navigate('/planning');
      } else if (type === 'planning_summary') {
        router.navigate(data?.period === 'month' ? '/summary?period=month' : '/summary?period=week');
      } else if (type === 'daily_reminder') {
        // Hatırlatmanın amacı işlem ekletmek → doğrudan hızlı ekleme ekranı.
        router.navigate('/quick-add');
      } else {
        // data.type taşımayan ESKİ zamanlanmış bildirimler (sürüm öncesi) → güvenli varsayılan.
        router.navigate('/(tabs)/dashboard');
      }
    });
    return () => sub.remove();
  }, [router]);

  return <PlanningRemindersBootstrap />;
}

/**
 * Paket 2: ödeme/özet hatırlatıcılarını kullanıcı tercihine göre (idempotent) yeniden kurar.
 * Kurallar, hesaplar veya tercih değişince ve her açılışta çalışır.
 */
function PlanningRemindersBootstrap() {
  const userId = useAuthStore((s) => s.session?.user?.id ?? null);
  const locale = useAppStore((s) => s.locale);
  const prefsUserId = usePlanningPrefsStore((s) => s.userId);
  const prefs = usePlanningPrefsStore((s) => s.prefs);
  const hydratePrefs = usePlanningPrefsStore((s) => s.hydrate);
  const { plannedSources, isLoading } = usePlanningData();
  const { data: categories } = useCategories();
  // Premium yoksa planlama hatırlatıcıları kurulmaz (mevcutlar iptal edilir); tercih saklanır.
  const premiumHydrated = usePremiumStore((s) => s.hydrated);
  const remindersAllowed = useEntitlement('planning.paymentReminders');

  useEffect(() => {
    void hydratePrefs(userId);
  }, [userId, hydratePrefs]);

  useEffect(() => {
    if (!userId || prefsUserId !== userId || isLoading || !premiumHydrated) return;
    // Kısa gecikme: art arda gelen veri değişikliklerinde (işlem ekleme, senkron) tek kurulum.
    const timer = setTimeout(() => {
      const names = new Map(
        (categories ?? []).map((c) => [c.id, categoryLabel(c, (k) => i18n.t(k))])
      );
      void syncPlanningReminders({
        userId,
        prefs: remindersAllowed ? prefs : { ...prefs, payments: false, cardDue: false, summaries: false },
        ...plannedSources,
        locale,
        categoryName: (id) => names.get(id),
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    userId,
    prefsUserId,
    prefs,
    plannedSources,
    locale,
    categories,
    isLoading,
    premiumHydrated,
    remindersAllowed,
  ]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontMap);
  const hydrated = useAppStore((s) => s.hydrated);
  // Ekran geçişlerinde beyaz/siyah flaş olmasın: stack zemini temanın kâğıt rengi.
  const themeMode = useAppStore((s) => s.themeMode);
  const stackBackground = (themeMode === 'dark' ? darkColors : lightColors).background;
  const dailyExpenseRemindersEnabled = useAppStore((s) => s.dailyExpenseRemindersEnabled);
  const remindersUserId = useAppStore((s) => s.remindersUserId);
  const hydrateDailyReminders = useAppStore((s) => s.hydrateDailyReminders);
  const hydrateMainCurrency = useAppStore((s) => s.hydrateMainCurrency);

  const initialized = useAuthStore((s) => s.initialized);
  const session = useAuthStore((s) => s.session);
  const setSession = useAuthStore((s) => s.setSession);
  const setInitialized = useAuthStore((s) => s.setInitialized);

  const lockInitialized = useLockStore((s) => s.initialized);
  const lockEnabled = useLockStore((s) => s.lockEnabled);
  const isLocked = useLockStore((s) => s.isLocked);
  const hydrateLock = useLockStore((s) => s.hydrate);

  const router = useRouter();
  const segments = useSegments();

  // Persist cache restore edildi mi. resumePausedMutations İKİ koşul birden gerektirir:
  // restore bitmiş olmalı (kuyruk yüklensin) VE oturum hazır olmalı (sahiplik doğrulanabilsin).
  // Tek başına `onSuccess` içinde resume etmek yetmiyordu: restore auth'tan ÖNCE bitiyor,
  // o an session henüz null olduğu için kuyruk o açılış boyunca hiç resume edilmiyordu.
  const [cacheRestored, setCacheRestored] = useState(false);

  // Fontlar + persisted tercihler + ilk auth + lock hydrate tamamlanana kadar splash'i tut.
  const ready =
    (fontsLoaded || !!fontError) && hydrated && initialized && lockInitialized;

  // Kilit ayarları KULLANICIYA ÖZEL: auth çözüldükten sonra oturumdaki kullanıcının kilidini
  // oku. Oturum yoksa/hesap değişince yeniden hydrate → başka hesabın PIN'i istenmez.
  const sessionUserId = session?.user?.id ?? null;
  useEffect(() => {
    if (!initialized) return;
    void hydrateLock(sessionUserId);
  }, [initialized, sessionUserId, hydrateLock]);

  // Hatırlatma tercihi de KULLANICIYA ÖZEL → hesap değişince yeniden oku (çıkışta sıfırlanır).
  useEffect(() => {
    if (!initialized) return;
    void hydrateDailyReminders(sessionUserId);
  }, [initialized, sessionUserId, hydrateDailyReminders]);

  useEffect(() => {
    if (!initialized) return;
    void hydrateMainCurrency(sessionUserId);
  }, [initialized, sessionUserId, hydrateMainCurrency]);

  // Arka plana düşünce kilitle (kilit açık + oturum varsa).
  useAppLifecycle();
  // Arka plandan dönüşte App Open reklamı (consent + oturum + frequency cap kapılı).
  useForegroundAppOpenAd();

  // Ağ izleme: NetInfo → görsel store + React Query onlineManager (otomatik resume/sync).
  useEffect(() => {
    startNetworkMonitoring();
    return () => stopNetworkMonitoring();
  }, []);

  // Yön politikası: telefonda dikey kilit, tablette serbest (bkz. lib/orientation.ts).
  useEffect(() => {
    void applyOrientationPolicy();
  }, []);

  // AdMob: önce EU/UK consent (UMP). canRequestAds FALSE ise reklam sistemi HİÇ başlatılmaz
  // (SDK init + interstitial + banner). Sonuç store'a yazılır → bannerlar da aynı kapıyı okur.
  // Web'de no-op (native yok). Native modül eksik/başlatma patlarsa açılışı engellememeli.
  const setAdsAllowed = useAppStore((s) => s.setAdsAllowed);
  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }
    void (async () => {
      try {
        const { canRequestAds } = await getConsentReady();
        if (!canRequestAds) {
          return; // consent kesinleşmedi/reddedildi → hiçbir reklam isteği yapılmaz
        }
        // Bu platformda hiç reklam birimi tanımlı değilse (ör. iOS birimleri henüz girilmedi)
        // SDK'yı başlatma, izin de sorma.
        if (!Object.values(AD_UNIT_IDS).some(Boolean)) {
          return;
        }
        // iOS: kişiselleştirilmiş reklam için App Tracking Transparency izni. UMP formu izni zaten
        // sorduysa pencere açmadan mevcut durumu döner. Red → reklamlar kişiselleştirilmeden gelir.
        if (Platform.OS === 'ios') {
          await requestTrackingPermissionIos();
        }
        await mobileAds().initialize();
        initInterstitial();
        initRewarded();
        initAppOpen();
        setAdsAllowed(true);
      } catch (e) {
        if (__DEV__) console.warn('[MoneyPad] AdMob init skipped:', e);
      }
    })();
  }, [setAdsAllowed]);

  // Zamanlamaları tercihle senkronla. YALNIZCA tercih aktif kullanıcı için hydrate edildiyse
  // çalışır (remindersUserId === sessionUserId) — aksi halde önceki hesabın değeriyle yanlış
  // schedule/cancel yapılırdı. Oturum yokken hiç dokunma: başka hesabın zamanlamaları silinmesin.
  useEffect(() => {
    if (!hydrated || !sessionUserId || remindersUserId !== sessionUserId) return;
    void syncDailyExpenseReminders(dailyExpenseRemindersEnabled, sessionUserId);
  }, [dailyExpenseRemindersEnabled, hydrated, sessionUserId, remindersUserId]);

  // Supabase session'ı yükle + değişiklikleri dinle.
  useEffect(() => {
    let mounted = true;
    // Auth bootstrap DAYANIKLILIĞI: burada fırlatılan herhangi bir hata (deep link okuma,
    // OAuth callback, session storage bozulması) setInitialized()'a ulaşılmasını engellerse
    // splash SONSUZA KADAR açık kalır ve uygulama tamamen kullanılamaz olur. Bu yüzden her
    // adım ayrı korunur ve setInitialized finally'de ÇAĞRILIR.
    void (async () => {
      // OAuth callback BURADA İŞLENMEZ. Tek sahip prensibi: code exchange'i signInWithGoogle
      // (openAuthSessionAsync sonucu) veya cold-start'ta `auth/callback` ekranı yapar. Burada
      // üçüncü bir kez denemek yarışa ve yanlış "something went wrong" toast'ına yol açıyordu.
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(data.session);
      } catch (e) {
        // Session storage okunamıyor (bozuk kayıt/SecureStore hatası) → GÜVENLİ TARAF:
        // oturumsuz başla. Kullanıcı tekrar giriş yapar; yanlış oturumla açılmaktan iyidir.
        if (__DEV__) console.warn('[MoneyPad/auth] getSession failed, starting signed out:', e);
        if (mounted) {
          setSession(null);
        }
      } finally {
        // Unmount olduysa store'a dokunma; olmadıysa splash MUTLAKA kalksın.
        if (mounted) {
          setInitialized();
        }
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const hadSession = useAuthStore.getState().session != null;
      const previousUserId = useAuthStore.getState().session?.user?.id ?? null;
      setSession(nextSession);
      // Refresh token geçersiz/expired olduğunda Supabase otomatik SIGNED_OUT yayar.
      // Kullanıcı kendisi çıkış yapmadıysa (kasıtlı bayrağı yok) bu istemsiz bir oturum
      // sonlanmasıdır → kullanıcıyı bilgilendir. Guard zaten login'e yönlendirir.
      if (event === 'SIGNED_OUT' && hadSession && !consumeIntentionalSignOut()) {
        useToastStore.getState().show('errors.auth.sessionExpired', 'info');
        // İSTEMSİZ çıkışta da gönüllü çıkıştaki temizlik yapılmalı: eskiden yalnızca
        // session sıfırlanıyor, cache + bekleyen mutation kuyruğu diskte kalıyordu →
        // sonraki hesap önceki kullanıcının verisini görebiliyor / kuyruğunu resume
        // edebiliyordu. clearAppCache signOut ile AYNI helper (bkz. lib/clearAppCache.ts).
        void clearAppCache().catch((e) => {
          if (__DEV__) console.warn('[MoneyPad/auth] involuntary sign-out cache clear failed:', e);
        });
        // Zamanlanmış bildirimler de bu kullanıcıya aitti — cihazda çalışmaya devam etmesin.
        if (previousUserId) {
          void cancelUserNotifications(previousUserId);
        }
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [setSession, setInitialized]);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  // Bekleyen offline kuyruğu YALNIZCA restore bitmiş + oturum hazırken resume et.
  // Oturum yokken resume etmek diskte kalmış bir kuyruğu sahipsiz çalıştırmayı deniyordu;
  // payload'daki ownerUserId ikinci savunma katmanı olarak yine reddeder ama gereksiz
  // DB/auth trafiği üretirdi (bkz. lib/mutationOwner.ts).
  useEffect(() => {
    if (!cacheRestored || !initialized || !sessionUserId) return;
    void queryClient.resumePausedMutations();
  }, [cacheRestored, initialized, sessionUserId]);

  // Giriş sonrası ilk yüklemede tekrarlayan işlemleri tetikle (cron + foreground'a ek
  // belt-and-suspenders catch-up). RPC idempotent — çift üretim olmaz. Sessiz başarısızlık.
  const userId = session?.user?.id;
  useEffect(() => {
    if (!ready || !userId) return;
    processRecurringRules()
      .then((created) => {
        if (created > 0) {
          void queryClient.invalidateQueries({ queryKey: transactionsKey });
        }
      })
      .catch(() => {
        /* sessiz */
      });
  }, [ready, userId]);

  // Auth guard: oturum durumuna göre yönlendir.
  useEffect(() => {
    if (!ready) return;
    const inAuthGroup = segments[0] === '(auth)';
    const inTabsGroup = segments[0] === '(tabs)';
    // reset-password-otp: verifyOtp recovery session açar ama kullanıcı yeni şifresini
    // belirleyene (updateUser) kadar ekranda kalmalı — guard onu dashboard'a atmasın.
    // reset-password (eski deep link) artık forgot-password'a redirect ediyor.
    const onResetPassword =
      inAuthGroup &&
      (segments[1] === 'reset-password' || segments[1] === 'reset-password-otp');
    if (session && inAuthGroup && !onResetPassword) {
      router.replace('/(tabs)/dashboard');
    } else if (!session && inTabsGroup) {
      router.replace('/');
    }
  }, [ready, session, segments, router]);

  if (!ready) {
    return null;
  }

  // Kilit ekranı Stack'in ÜSTÜNDE overlay olarak render edilir; alttaki ekranlar
  // unmount olmaz (state korunur, açılış hızlı olur).
  const showLock = !!session && lockEnabled && isLocked;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister: asyncStoragePersister,
            maxAge: 1000 * 60 * 60 * 24 * 7, // 7 gün — daha eski cache temizlenir
            buster: 'v1', // tip/şema değişiminde bump et → eski cache geçersiz
            dehydrateOptions: {
              shouldDehydrateQuery: () => true,
            },
          }}
          onSuccess={() => setCacheRestored(true)}
        >
          <ThemeProvider>
            <View style={{ flex: 1 }}>
              <ErrorBoundary>
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: 'slide_from_right',
                  gestureEnabled: true,
                  contentStyle: { backgroundColor: stackBackground },
                }}
              >
                <Stack.Screen name="index" options={{ animation: 'fade' }} />
                <Stack.Screen name="auth/callback" options={{ animation: 'fade' }} />
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
                <Stack.Screen name="pin-setup" />
                <Stack.Screen name="setup" options={{ animation: 'fade', gestureEnabled: false }} />
                <Stack.Screen name="recurring-rules" />
                <Stack.Screen name="transactions" />
                <Stack.Screen name="reminders" />
                <Stack.Screen name="categories" />
                <Stack.Screen name="subscriptions" />
                <Stack.Screen name="accounts" />
                <Stack.Screen name="account-detail" />
                <Stack.Screen name="planning" />
                <Stack.Screen name="calendar" />
                <Stack.Screen name="summary" />
                <Stack.Screen name="installment" />
                <Stack.Screen name="debts" />
                <Stack.Screen name="net-worth" />
                <Stack.Screen
                  name="debt-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen name="privacy" />
                <Stack.Screen name="terms" />
                <Stack.Screen
                  name="delete-account"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="profile-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="set-password"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="export"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="import"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="premium"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="quick-add"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="transaction-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="subscription-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="budget-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="account-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="transfer-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="goal-edit"
                  options={{
                    presentation: 'modal',
                    headerShown: false,
                    animation: 'slide_from_bottom',
                  }}
                />
              </Stack>
              </ErrorBoundary>
              {session ? <NotificationsBootstrap /> : null}
              {session ? <WidgetBootstrap /> : null}
              {session ? <MainCurrencyBootstrap /> : null}
              <PremiumBootstrap />
              {showLock ? <LockScreen /> : null}
              <Toast />
              <AlertHost />
            </View>
          </ThemeProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
