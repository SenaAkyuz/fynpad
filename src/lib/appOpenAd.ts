import { AppOpenAd, AdEventType } from 'react-native-google-mobile-ads';

import { adAllowed } from '@/lib/adPolicy';

import { AD_UNIT_IDS, APP_OPEN_MAX_AGE_MS, APP_OPEN_MIN_INTERVAL_MS } from './ads';
import { createFullScreenAdController } from './fullScreenAd';

const controller = createFullScreenAdController({
  unitId: AD_UNIT_IDS.appOpen,
  maxAgeMs: APP_OPEN_MAX_AGE_MS,
  create: (cb) => {
    const ad = AppOpenAd.createForAdRequest(AD_UNIT_IDS.appOpen);
    ad.addAdEventListener(AdEventType.LOADED, cb.onLoaded);
    ad.addAdEventListener(AdEventType.OPENED, cb.onOpened);
    ad.addAdEventListener(AdEventType.CLOSED, cb.onClosed);
    ad.addAdEventListener(AdEventType.ERROR, cb.onError);
    return ad;
  },
});

let lastShownAt = 0;

/** Consent + SDK init'ten sonra bir kere çağrılır (_layout.tsx). */
export function initAppOpen(): void {
  // Açılış reklamı kapalı (bkz. adPolicy.ts); yüklenmez.
  if (!adAllowed('appOpen')) return;
  controller.start();
}

/** Uygulama arka plandan dönerken çağrılır; frequency cap'e takılırsa sessizce vazgeçer. */
export function maybeShowAppOpen(): void {
  if (!adAllowed('appOpen')) return;
  if (Date.now() - lastShownAt < APP_OPEN_MIN_INTERVAL_MS) {
    return;
  }
  if (controller.show()) {
    lastShownAt = Date.now();
  }
}
