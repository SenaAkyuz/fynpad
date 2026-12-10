import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { AdEventType, InterstitialAd } from 'react-native-google-mobile-ads';

import { adAllowed } from '@/lib/adPolicy';
import { msSinceLastNavigation } from '@/lib/navigation';

import {
  AD_UNIT_IDS,
  INTERSTITIAL_MIN_INTERVAL_MS,
  INTERSTITIAL_TRANSACTION_THRESHOLD,
} from './ads';
import {
  createFullScreenAdController,
  getLastFullScreenAdClosedAt,
  isFullScreenAdActive,
} from './fullScreenAd';

/**
 * Sayfa kapandıktan sonra reklamdan önce beklenen süre: kapanış animasyonu biter, kullanıcı
 * sonucu görür. Bu sırada yeni bir ekran açtıysa (yeni bir göreve başladıysa) reklam gösterilmez.
 */
export const INTERSTITIAL_SETTLE_MS = 1200;

/** Saf karar: bekleme sonrası reklam hâlâ uygun mu? */
export function canShowAfterSettle(p: {
  appActive: boolean;
  otherAdActive: boolean;
  msSinceNavigation: number;
}): boolean {
  return p.appActive && !p.otherAdActive && p.msSinceNavigation >= INTERSTITIAL_SETTLE_MS;
}

const COUNT_KEY = 'interstitial_tx_count';
const LAST_SHOWN_KEY = 'interstitial_last_shown';

const isWeb = Platform.OS === 'web';

const controller = createFullScreenAdController({
  unitId: AD_UNIT_IDS.interstitial,
  create: (cb) => {
    const ad = InterstitialAd.createForAdRequest(AD_UNIT_IDS.interstitial);
    ad.addAdEventListener(AdEventType.LOADED, cb.onLoaded);
    ad.addAdEventListener(AdEventType.OPENED, cb.onOpened);
    ad.addAdEventListener(AdEventType.CLOSED, cb.onClosed);
    ad.addAdEventListener(AdEventType.ERROR, cb.onError);
    return ad;
  },
});

/** Consent + SDK init'ten sonra bir kere çağrılır (_layout.tsx). İlk reklamı önceden yükler. */
export function initInterstitial(): void {
  // iOS'ta ve Premium'da hiç yüklenmez (boşa istek yok).
  if (!adAllowed('interstitial')) return;
  controller.start();
}

/**
 * Kullanıcı bir görevi BİTİRDİĞİNDE (işlem/hedef/abonelik kaydı, export) çağrılır — forma
 * girerken veya akışın ortasında ASLA (AdMob/Play "disruptive ads" politikası). Üç koşul
 * birlikte sağlanırsa gösterir:
 *  - Son gösterimden bu yana >= INTERSTITIAL_TRANSACTION_THRESHOLD görev tamamlandı
 *  - Son gösterimden bu yana >= INTERSTITIAL_MIN_INTERVAL_MS geçti
 *  - Son TAM EKRAN reklamdan (rewarded / app open dahil) >= INTERSTITIAL_MIN_INTERVAL_MS geçti
 * Reklam henüz yüklenmediyse sadece sayacı artırır. Web'de no-op.
 */
export async function maybeShowInterstitial(): Promise<void> {
  if (isWeb || !adAllowed('interstitial')) {
    return;
  }

  const countStr = await AsyncStorage.getItem(COUNT_KEY);
  const count = (countStr ? parseInt(countStr, 10) : 0) + 1;

  const lastShownStr = await AsyncStorage.getItem(LAST_SHOWN_KEY);
  const lastShown = lastShownStr ? parseInt(lastShownStr, 10) : 0;
  const now = Date.now();

  const thresholdMet = count >= INTERSTITIAL_TRANSACTION_THRESHOLD;
  const intervalMet =
    now - lastShown >= INTERSTITIAL_MIN_INTERVAL_MS &&
    now - getLastFullScreenAdClosedAt() >= INTERSTITIAL_MIN_INTERVAL_MS;

  let shown = false;
  if (thresholdMet && intervalMet && controller.isReady()) {
    await new Promise((r) => setTimeout(r, INTERSTITIAL_SETTLE_MS));
    shown =
      canShowAfterSettle({
        appActive: AppState.currentState === 'active',
        otherAdActive: isFullScreenAdActive(),
        msSinceNavigation: msSinceLastNavigation(),
      }) && controller.show();
  }
  if (shown) {
    await AsyncStorage.setItem(COUNT_KEY, '0');
    await AsyncStorage.setItem(LAST_SHOWN_KEY, String(Date.now()));
    // Not: yeniden yükleme controller'ın CLOSED işleyicisinde yapılır.
  } else {
    await AsyncStorage.setItem(COUNT_KEY, String(count));
  }
}
