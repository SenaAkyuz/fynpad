import { isPremiumNow, useIsPremium } from '@/stores/usePremiumStore';

/**
 * Merkezi yetki (entitlement) noktası. Ekranlar özellik anahtarıyla sorar; abonelik ayrıntısını
 * (RevenueCat, entitlement "premium") bilmez.
 *
 * Kurallar:
 *  - Yayınlanmış sürümdeki her özellik ve temel finans araçları ÜCRETSİZ kalır (eski
 *    kullanıcıların hakları korunur).
 *  - Abonelik bitince kayıt silinmez, verilere erişim engellenmez; yalnızca aşağıdaki Premium
 *    araçlarına yeni giriş kapanır.
 */
export type Feature =
  // Ücretsiz
  | 'planning.safeToSpend'
  | 'goals.contributionHistory'
  | 'cards.statements'
  | 'finance.installments'
  | 'finance.debts'
  | 'capture.text'
  // Premium
  | 'planning.calendar'
  | 'planning.summaries'
  | 'planning.paymentReminders'
  | 'finance.netWorthHistory'
  | 'fx.convertedTotals'
  | 'import.files'
  | 'capture.receiptOcr'
  | 'capture.voice'
  | 'widgets.home';

export const PREMIUM_FEATURES: readonly Feature[] = [
  'planning.calendar',
  'planning.summaries',
  'planning.paymentReminders',
  'finance.netWorthHistory',
  'fx.convertedTotals',
  'import.files',
  'capture.receiptOcr',
  'capture.voice',
  'widgets.home',
];

/**
 * Yalnızca geliştirme: RevenueCat anahtarı/yerel modülü olmayan dev istemcisinde Premium
 * araçlarını denemek için `.env` → EXPO_PUBLIC_PREMIUM_DEV_UNLOCK=1. Production'da etkisizdir.
 */
const DEV_UNLOCK = __DEV__ && process.env.EXPO_PUBLIC_PREMIUM_DEV_UNLOCK === '1';

export function isPremiumFeature(feature: Feature): boolean {
  return PREMIUM_FEATURES.includes(feature);
}

/** Saf karar (test edilebilir). */
export function canUse(feature: Feature, premium: boolean): boolean {
  return !isPremiumFeature(feature) || premium || DEV_UNLOCK;
}

/** React dışı (hatırlatıcı kurulumu, widget, reklam). */
export function hasEntitlement(feature: Feature): boolean {
  return canUse(feature, isPremiumNow());
}

/** React: abonelik değişince yeniden çizer. */
export function useEntitlement(feature: Feature): boolean {
  return canUse(feature, useIsPremium());
}

/** Premium: tamamen reklamsız. */
export function adsDisabledByPremium(): boolean {
  return isPremiumNow();
}
