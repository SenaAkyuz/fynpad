import type { ConvertedTransactions } from '@/lib/fxHistory';
import { toCents } from '@/lib/money';
import type { Currency, Transaction } from '@/types';

/** Bir para birimindeki gelir/gider toplamı (kuruş). */
export type CurrencyTotals = {
  currency: Currency;
  incomeCents: number;
  expenseCents: number;
};

/**
 * İşlemler ekranı özeti (uygulamanın ortak para birimi kuralı; para birimleri asla ham toplanmaz):
 *  - single: seçili para birimi (filtre / hesap) ya da listede tek para birimi varsa o.
 *  - perCurrency: "Tümü" + birden fazla para birimi, ücretsiz (veya kur henüz yok) → her para
 *    biriminin toplamı ayrı satırda.
 *  - converted: "Tümü" + birden fazla para birimi, Premium → işlem tarihindeki ECB kuruyla ana
 *    para biriminde tek toplam (yaklaşık, "≈"). Kuru bulunamayan kayıt `missing` ile bildirilir.
 */
export type TransactionsSummary =
  | (CurrencyTotals & { mode: 'single'; otherCount: number })
  | { mode: 'perCurrency'; rows: CurrencyTotals[] }
  | (CurrencyTotals & { mode: 'converted'; missing: number; rateDate: string | null });

function totalsOf(items: readonly Transaction[], currency: Currency): CurrencyTotals {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const tx of items) {
    if (tx.currency !== currency) continue;
    if (tx.kind === 'income') incomeCents += toCents(tx.amount);
    else expenseCents += toCents(tx.amount);
  }
  return { currency, incomeCents, expenseCents };
}

/** Para birimi başına toplamlar: ana para birimi önce, sonra kayıt sayısına göre. */
export function totalsByCurrency(items: readonly Transaction[], main: Currency): CurrencyTotals[] {
  const counts = new Map<Currency, number>();
  for (const tx of items) counts.set(tx.currency, (counts.get(tx.currency) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a, na], [b, nb]) => (a === main ? -1 : b === main ? 1 : nb - na))
    .map(([c]) => totalsOf(items, c));
}

export function summarizeTransactions(p: {
  items: readonly Transaction[];
  main: Currency;
  /** Seçili para birimi filtresi ya da filtrelenen hesabın para birimi. */
  preferred?: Currency | null;
  /** Premium "Tümü": ana para birimine çevrilmiş liste (kurlar geldiyse); yoksa ayrı toplamlar. */
  converted?: ConvertedTransactions | null;
}): TransactionsSummary | null {
  const { items, main, preferred, converted } = p;
  if (items.length === 0) return null;
  const currencies = new Set(items.map((tx) => tx.currency));
  const single: Currency | null =
    preferred && currencies.has(preferred)
      ? preferred
      : currencies.size === 1
        ? items[0].currency
        : null;
  if (single) {
    const otherCount = items.filter((tx) => tx.currency !== single).length;
    return { mode: 'single', ...totalsOf(items, single), otherCount };
  }
  if (converted) {
    return {
      mode: 'converted',
      ...totalsOf(converted.transactions, main),
      missing: converted.missing,
      rateDate: converted.rateDate,
    };
  }
  return { mode: 'perCurrency', rows: totalsByCurrency(items, main) };
}
