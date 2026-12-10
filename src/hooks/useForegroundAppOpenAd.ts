import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { APP_OPEN_MIN_BACKGROUND_MS } from '@/lib/ads';
import { maybeShowAppOpen } from '@/lib/appOpenAd';
import { getLastFullScreenAdClosedAt, isFullScreenAdActive } from '@/lib/fullScreenAd';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';

/** Başka bir tam ekran reklamın hemen ardından dönüşte App Open çıkmasın. */
const AFTER_OTHER_AD_GRACE_MS = 15 * 1000;

/**
 * Uygulama arka plandan ÖN PLANA dönünce App Open reklamı gösterir. Soğuk açılışta
 * GÖSTERMEZ (splash/kilit/oturum akışını bozmamak için). Koşullar:
 *  - consent izin verdi (adsAllowed) ve kullanıcı giriş yapmış
 *  - arka planda >= APP_OPEN_MIN_BACKGROUND_MS kaldı (kısa app-switch / izin penceresi değil)
 *  - dönüş, başka bir tam ekran reklamın (interstitial/rewarded) kapanışı değil
 * Gösterim aralığı (APP_OPEN_MIN_INTERVAL_MS) ve reklam tazeliği lib/appOpenAd'de.
 */
export function useForegroundAppOpenAd(): void {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    let backgroundedAt: number | null = null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        // Reklam kendi Activity'sini açınca da 'background' gelir → o durumu sayma.
        if (!isFullScreenAdActive()) {
          backgroundedAt = Date.now();
        }
        return;
      }
      if (state !== 'active' || backgroundedAt === null) return;

      const awayMs = Date.now() - backgroundedAt;
      backgroundedAt = null;

      if (!useAppStore.getState().adsAllowed) return;
      if (!useAuthStore.getState().session) return;
      if (awayMs < APP_OPEN_MIN_BACKGROUND_MS) return;
      if (isFullScreenAdActive()) return;
      if (Date.now() - getLastFullScreenAdClosedAt() < AFTER_OTHER_AD_GRACE_MS) return;

      maybeShowAppOpen();
    });
    return () => sub.remove();
  }, []);
}
