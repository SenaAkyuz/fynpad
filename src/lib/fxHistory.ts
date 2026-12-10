import { isSupportedCurrency, roundForCurrency } from '@/lib/currencies';
import type { Currency, Transaction } from '@/types';

/**
 * Tarihli ECB kurları (Frankfurter v2, ücretsiz, anahtarsız; istekte kullanıcı verisi yok).
 *
 * Kural (tek yer):
 *  - Akış (gelir/gider, bütçe harcaması, rapor) → İŞLEM TARİHİNDEKİ kur. Hafta sonu/tatilde son
 *    iş gününün kuru; aralıktan önceki tarihte aralığın ilk kuru.
 *  - Bakiye / net varlık / gelecekteki ödeme → güncel kur (lib/fx → convert).
 *  - Dönüştürülmüş her toplam yaklaşık değerdir; ekranda "≈" ve kur tarihi gösterilir.
 *  - Kayıtların kendi tutarı/para birimi ASLA değişmez; dönüşüm yalnızca gösterimdir.
 */
export const FX_SERIES_URL = 'https://api.frankfurter.dev/v2/providers/ecb/rates';

export type FxSeries = {
  /** Artan sırada ECB yayın günleri. */
  dates: string[];
  /** Gün → (1 EUR karşılığı). EUR = 1. */
  byDate: Record<string, Partial<Record<Currency, number>>>;
};

type Row = { date?: unknown; base?: unknown; quote?: unknown; rate?: unknown };

export function parseEcbSeries(json: unknown): FxSeries {
  if (!Array.isArray(json)) throw new Error('fx_invalid_response');
  const byDate: FxSeries['byDate'] = {};
  for (const r of json as Row[]) {
    if (r.base !== 'EUR' || typeof r.quote !== 'string' || typeof r.rate !== 'number') continue;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    if (!isSupportedCurrency(r.quote) || !(r.rate > 0) || !Number.isFinite(r.rate)) continue;
    (byDate[r.date] ??= { EUR: 1 })[r.quote] = r.rate;
  }
  const dates = Object.keys(byDate).sort();
  if (dates.length === 0) throw new Error('fx_invalid_response');
  return { dates, byDate };
}

/** Sorgu aralığı: hafta sonu/tatil başlangıcı için 7 gün geriden, bugünden ileri değil. */
export function seriesRange(from: string, to: string, today: string): { from: string; to: string } {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  const start = d.toISOString().slice(0, 10);
  const end = to > today ? today : to;
  return { from: start, to: end < start ? start : end };
}

export async function fetchEcbSeries(
  from: string,
  to: string,
  quotes: Currency[]
): Promise<FxSeries> {
  const list = quotes.filter((c) => c !== 'EUR');
  const params = `base=EUR&from=${from}&to=${to}` + (list.length ? `&quotes=${list.join(',')}` : '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${FX_SERIES_URL}?${params}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`fx_http_${res.status}`);
    return parseEcbSeries(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

/** `date` gününde geçerli ECB günü (son iş günü); aralıktan önceyse ilk gün. */
export function effectiveDate(series: FxSeries, date: string): string | null {
  const { dates } = series;
  if (dates.length === 0) return null;
  let lo = 0;
  let hi = dates.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= date) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return dates[found < 0 ? 0 : found];
}

/** Tutarı işlem tarihindeki kurla çevirir; kur yoksa null. */
export function convertOn(
  amount: number,
  from: Currency,
  to: Currency,
  date: string,
  series: FxSeries | null | undefined
): number | null {
  if (from === to) return amount;
  if (!series) return null;
  const day = effectiveDate(series, date);
  if (!day) return null;
  const rates = series.byDate[day];
  const rf = rates?.[from];
  const rt = rates?.[to];
  if (!rf || !rt) return null;
  return roundForCurrency((amount * rt) / rf, to);
}

export type ConvertedTransactions = {
  /** Hedef para birimine çevrilmiş kopyalar (asıl kayıtlar değişmez). */
  transactions: Transaction[];
  /** Kuru bulunamadığı için toplama girmeyen kayıt sayısı. */
  missing: number;
  /** Kullanılan en yeni ECB günü (kur tarihi notu için); dönüşüm yoksa null. */
  rateDate: string | null;
};

/**
 * İşlemleri hedef para birimine, her birini kendi tarihindeki kurla çevirir. Aynı para birimindeki
 * kayıtlar olduğu gibi kalır. Kuru olmayan kayıt (sunucuya ulaşılamadı) toplam dışında kalır ve
 * `missing` ile bildirilir — sessizce yanlış toplam üretilmez.
 */
export function convertTransactions(
  transactions: Transaction[],
  to: Currency,
  series: FxSeries | null | undefined
): ConvertedTransactions {
  const out: Transaction[] = [];
  let missing = 0;
  let rateDate: string | null = null;
  for (const tx of transactions) {
    if (tx.currency === to) {
      out.push(tx);
      continue;
    }
    const amount = convertOn(tx.amount, tx.currency, to, tx.date, series);
    if (amount == null) {
      missing += 1;
      continue;
    }
    const day = series ? effectiveDate(series, tx.date) : null;
    if (day && (!rateDate || day > rateDate)) rateDate = day;
    out.push({ ...tx, amount, currency: to });
  }
  return { transactions: out, missing, rateDate };
}
