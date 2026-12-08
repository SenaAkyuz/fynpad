import { Platform } from 'react-native';

import { adsDisabledByPremium } from '@/lib/entitlements';

/**
 * Reklam düzeni (tek nokta):
 *  - Premium: hiç reklam yok (banner, geçiş, açılış, ödüllü).
 *  - iOS: geçiş (interstitial) ve açılış (app open) reklamı kapalı.
 *  - Android: açılış reklamı kapalı; geçiş reklamı seyrek (bkz. ads.ts eşikleri).
 *  - Ödüllü reklam isteğe bağlıdır (dışa aktarma kilidini kullanıcı isterse açar).
 */
export type AdFormat = 'banner' | 'interstitial' | 'appOpen' | 'rewarded';

export function formatAllowed(format: AdFormat, os: string, premium: boolean): boolean {
  if (premium) return false;
  if (format === 'appOpen') return false;
  if (format === 'interstitial') return os === 'android';
  return true;
}

export function adAllowed(format: AdFormat): boolean {
  return formatAllowed(format, Platform.OS, adsDisabledByPremium());
}
