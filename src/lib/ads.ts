import { Platform } from 'react-native';
import { TestIds } from 'react-native-google-mobile-ads';

/**
 * Reklam birim ID'leri — gerçek AdMob ID'lerine geçiş TEK NOKTADAN buradan yapılır.
 *
 * ⚠️ PRODUCTION'A GEÇMEDEN ÖNCE:
 *   1. AdMob Console'dan ilgili formatın (rewarded, app open ...) Ad Unit ID'sini oluştur.
 *   2. Aşağıdaki __PROD_IDS__ objesinde ilgili alanı doldur (`ca-app-pub-XXXX/YYYY`).
 *   3. app.json'daki androidAppId/iosAppId'nin gerçek App ID olduğundan emin ol.
 *
 * Boş ('') bırakılan birim PRODUCTION'DA KAPALIDIR: o format hiç yüklenmez/gösterilmez ve
 * kullanıcı akışı etkilenmez. Yani ID'yi doldurmadan yayınlamak güvenlidir, sadece o format
 * gelir getirmez.
 *
 * __DEV__ RN'in yerleşik global'i: development build'de true, production build'de false.
 * Yani test/gerçek ID geçişi otomatik olur — __PROD_IDS__ dolu olduğu sürece elle değişiklik gerekmez.
 */
/** Android reklam birimleri (AdMob → MoneyPad Android uygulaması). */
const ANDROID_PROD_IDS = {
  banner: 'ca-app-pub-5759922022739187/4734489912',
  interstitial: 'ca-app-pub-5759922022739187/5361175873',
  rewarded: 'ca-app-pub-5759922022739187/8212723356', // Rewarded (ödüllü video) — export ekranında kullanılır
  appOpen: 'ca-app-pub-5759922022739187/2940040362', // App Open — arka plandan dönüşte gösterilir
};

/**
 * iOS reklam birimleri (AdMob → MoneyPad iOS uygulaması). Android birimleri iOS'ta çalışmaz;
 * formatlar ve kullanım yerleri Android ile birebir aynıdır.
 */
const IOS_PROD_IDS = {
  banner: 'ca-app-pub-5759922022739187/7822019696',
  interstitial: 'ca-app-pub-5759922022739187/7498199022',
  rewarded: 'ca-app-pub-5759922022739187/2513465653',
  appOpen: 'ca-app-pub-5759922022739187/9450796130',
};

const __PROD_IDS__ = Platform.OS === 'ios' ? IOS_PROD_IDS : ANDROID_PROD_IDS;

export const AD_UNIT_IDS = {
  banner: __DEV__ ? TestIds.BANNER : __PROD_IDS__.banner,
  interstitial: __DEV__ ? TestIds.INTERSTITIAL : __PROD_IDS__.interstitial,
  rewarded: __DEV__ ? TestIds.REWARDED : __PROD_IDS__.rewarded,
  appOpen: __DEV__ ? TestIds.APP_OPEN : __PROD_IDS__.appOpen,
};

/**
 * Interstitial frequency cap: her N tamamlanan işlemde bir VE son TAM EKRAN reklamdan
 * (herhangi bir format) en az MIN_INTERVAL geçmişse göster.
 * "İşlem" = işlem/hedef/abonelik kaydetme gibi kullanıcının bir görevi bitirdiği an.
 */
// Seyrek: yalnızca Android, ücretsiz kullanıcı (bkz. adPolicy.ts).
export const INTERSTITIAL_TRANSACTION_THRESHOLD = 6; // her N işlemde bir (eskiden 2)
export const INTERSTITIAL_MIN_INTERVAL_MS = 15 * 60 * 1000; // min 15 dakika (eskiden 60 sn)

/** Rewarded: izlenen bir reklam export'u kaç ms boyunca açık tutar (CSV + PDF için tek video). */
export const EXPORT_UNLOCK_MS = 30 * 60 * 1000;

/** App Open: arka planda en az bu kadar kaldıysa göster (kısa app-switch'lerde çıkmasın). */
export const APP_OPEN_MIN_BACKGROUND_MS = 60 * 1000;
/** App Open: iki gösterim arası minimum süre. */
export const APP_OPEN_MIN_INTERVAL_MS = 4 * 60 * 1000;
/** App Open reklamları ~4 saat sonra geçersiz olur; bundan eskiyse atılıp yenisi yüklenir. */
export const APP_OPEN_MAX_AGE_MS = 3 * 60 * 60 * 1000;
