/**
 * Kuruş (tam sayı) tabanlı para aritmetiği. DB tutarları numeric(15,2); JS number ile doğrudan
 * toplamak 0.1 + 0.2 gibi kayan nokta hataları üretir. Tüm bakiye hesapları kuruş cinsinden
 * tam sayılarla yapılır, yalnızca gösterimde ondalığa çevrilir.
 *
 * Sınır: numeric(15,2) en fazla ~1e13 → 1e15 kuruş < Number.MAX_SAFE_INTEGER (9e15). Güvenli.
 */

/** Ondalık tutarı (number ya da PostgREST'in string'i) en yakın kuruşa çevirir. */
export function toCents(value: number | string): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return 0;
  // 1.005 * 100 = 100.49999… gibi durumlar için önce 6 haneye yuvarla, sonra tam sayıya.
  return Math.round(Number((n * 100).toFixed(6)));
}

/** Kuruşu ondalık tutara çevirir (2 hane). -0'ı 0 yapar. */
export function fromCents(cents: number): number {
  const v = cents / 100;
  return v === 0 ? 0 : v;
}

/** Tutarları kuruş cinsinden toplar. */
export function sumCents(values: readonly (number | string)[]): number {
  let total = 0;
  for (const v of values) total += toCents(v);
  return total;
}
