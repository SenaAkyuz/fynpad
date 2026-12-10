import { AdEventType, RewardedAd, RewardedAdEventType } from 'react-native-google-mobile-ads';

import { adsDisabledByPremium } from '@/lib/entitlements';
import { AD_UNIT_IDS, EXPORT_UNLOCK_MS } from './ads';
import { createFullScreenAdController } from './fullScreenAd';

/**
 * - `earned`: kullanıcı videoyu izleyip ödülü kazandı.
 * - `dismissed`: kullanıcı ödülden önce kapattı → ödül VERİLMEZ.
 * - `unavailable`: reklam yok / gösterilemedi → çağıran akışı ENGELLEMEMELİ (fail-open).
 */
export type RewardedResult = 'earned' | 'dismissed' | 'unavailable';

let earned = false;
let pending: ((result: RewardedResult) => void) | null = null;

function settle(result: RewardedResult) {
  const resolve = pending;
  pending = null;
  earned = false;
  resolve?.(result);
}

const controller = createFullScreenAdController({
  unitId: AD_UNIT_IDS.rewarded,
  create: (cb) => {
    const ad = RewardedAd.createForAdRequest(AD_UNIT_IDS.rewarded);
    ad.addAdEventListener(RewardedAdEventType.LOADED, cb.onLoaded);
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    ad.addAdEventListener(AdEventType.OPENED, cb.onOpened);
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      cb.onClosed();
      settle(earned ? 'earned' : 'dismissed');
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      cb.onError();
      // Gösterim sırasındaki hata → bekleyen çağıranı serbest bırak (yükleme hatasında pending yok).
      if (pending) {
        settle('unavailable');
      }
    });
    return ad;
  },
});

/** Consent + SDK init'ten sonra bir kere çağrılır (_layout.tsx). */
export function initRewarded(): void {
  controller.start();
}

/** Ekran açılırken çağır: reklam hazır değilse yüklemeyi (yeniden) başlatır. */
export function prepareRewarded(): void {
  controller.ensureLoaded();
}

export function isRewardedReady(): boolean {
  return controller.isReady();
}

/**
 * Ödüllü videoyu gösterir ve KAPANANA kadar bekler. Hazır değilse beklemeden `unavailable`
 * döner (kullanıcıyı reklam yüzünden bloklamayız).
 */
export function showRewardedAd(): Promise<RewardedResult> {
  if (pending || !controller.isReady()) {
    return Promise.resolve('unavailable');
  }
  return new Promise<RewardedResult>((resolve) => {
    earned = false;
    pending = resolve;
    if (!controller.show()) {
      settle('unavailable');
    }
  });
}

// ── Export kilidi ────────────────────────────────────────────────────────────
// Bellekte tutulur (uygulama kapanınca sıfırlanır) — kasıtlı: sunucu/kalıcı bir hak değil,
// "bu oturumda bir video izledi" işaretidir.
let exportUnlockedUntil = 0;

export function isExportUnlocked(): boolean {
  // Premium: reklamsız, dışa aktarma her zaman açık.
  if (adsDisabledByPremium()) return true;
  return Date.now() < exportUnlockedUntil;
}

export function grantExportUnlock(): void {
  exportUnlockedUntil = Date.now() + EXPORT_UNLOCK_MS;
}
