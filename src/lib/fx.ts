import { isSupportedCurrency, roundForCurrency } from '@/lib/currencies';
import type { Currency } from '@/types';

/**
 * Döviz kurları: Frankfurter v2, sağlayıcı ECB (Avrupa Merkez Bankası), ücretsiz ve anahtarsız.
 * İstekte kullanıcı verisi gönderilmez (yalnızca "EUR bazlı ECB kurları" istenir).
 * ECB kurları iş günleri ~16:00 CET'de yayımlanır; hafta sonu/tatilde son iş gününün kuru geçerlidir.
 * Kurlar React Query önbelleğinde (cihazda kalıcı) tutulur; çevrimdışıyken son kur ve tarihi gösterilir.
 */
export const FX_URL = 'https://api.frankfurter.dev/v2/providers/ecb/rates?base=EUR';

export type FxRates = {
  /** Kurların geçerli olduğu ECB yayın günü (YYYY-MM-DD). */
  date: string;
  provider: 'ecb';
  /** 1 EUR karşılığı; EUR = 1. */
  rates: Partial<Record<Currency, number>>;
};

type RateRow = { date?: unknown; base?: unknown; quote?: unknown; rate?: unknown };

/** API yanıtını doğrular; beklenmeyen/eksik veride hata fırlatır (yanlış kurla hesap yapılmaz). */
export function parseEcbRates(json: unknown): FxRates {
  if (!Array.isArray(json)) throw new Error('fx_invalid_response');
  const rates: Partial<Record<Currency, number>> = { EUR: 1 };
  let date = '';
  for (const r of json as RateRow[]) {
    if (r.base !== 'EUR' || typeof r.quote !== 'string' || typeof r.rate !== 'number') continue;
    if (!isSupportedCurrency(r.quote) || !(r.rate > 0) || !Number.isFinite(r.rate)) continue;
    rates[r.quote] = r.rate;
    if (typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date > date) {
      date = r.date;
    }
  }
  if (!date || Object.keys(rates).length < 3) throw new Error('fx_invalid_response');
  return { date, provider: 'ecb', rates };
}

export async function fetchEcbRates(): Promise<FxRates> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(FX_URL, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`fx_http_${res.status}`);
    return parseEcbRates(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `amount` (from) → to. Çapraz kur EUR üzerinden: amount × (to/EUR) ÷ (from/EUR).
 * Sonuç hedef para biriminin hassasiyetine yuvarlanır (JPY/KRW/ISK tam sayı). Kur yoksa null.
 */
export function convert(
  amount: number,
  from: Currency,
  to: Currency,
  fx: FxRates | null | undefined
): number | null {
  if (from === to) return amount;
  const rf = fx?.rates[from];
  const rt = fx?.rates[to];
  if (!rf || !rt) return null;
  return roundForCurrency((amount * rt) / rf, to);
}
