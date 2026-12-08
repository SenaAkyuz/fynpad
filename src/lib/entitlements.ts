/**
 * Merkezi yetki (entitlement) noktası. İleride RevenueCat Premium yalnızca burada bağlanır;
 * ekranlar özellik anahtarıyla sorar, abonelik ayrıntısını bilmez.
 *
 * Şimdilik abonelik entegrasyonu YOK: tüm özellikler herkese açık. Premium adayı özellikler
 * `PREMIUM_CANDIDATES` ile işaretli (yalnızca belge amaçlı; davranışı değiştirmez).
 */
export type Feature =
  | 'planning.safeToSpend'
  | 'planning.calendar'
  | 'planning.paymentReminders'
  | 'planning.summaries'
  | 'goals.contributionHistory'
  | 'cards.statements'
  | 'finance.installments'
  | 'finance.debts'
  | 'finance.netWorthHistory'
  | 'fx.convertedTotals'
  | 'capture.receiptOcr'
  | 'capture.voice'
  | 'widgets.home';

/**
 * İleride Premium'a bağlanması düşünülenler (onaylı planlar: takvim, özetler, hatırlatıcılar;
 * Paket 3: taksit, borç/alacak, net varlık geçmişi; Paket 4: kurla çevrilmiş toplamlar, fiş/ses ile ekleme, widget). Şimdilik hiçbiri kilitli değil.
 */
export const PREMIUM_CANDIDATES: readonly Feature[] = [
  'planning.calendar',
  'planning.summaries',
  'planning.paymentReminders',
  'finance.installments',
  'finance.debts',
  'finance.netWorthHistory',
  'fx.convertedTotals',
  'capture.receiptOcr',
  'capture.voice',
  'widgets.home',
];

export function hasEntitlement(_feature: Feature): boolean {
  return true;
}

/** React tarafı: ileride RevenueCat müşteri bilgisi değişince yeniden render edecek kanca. */
export function useEntitlement(feature: Feature): boolean {
  return hasEntitlement(feature);
}
