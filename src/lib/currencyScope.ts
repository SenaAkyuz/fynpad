import { SUPPORTED_CURRENCIES } from '@/lib/currencies';
import type { Currency, Transaction } from '@/types';

/**
 * Para birimi güvenliği (docs/claude-fix-plan/02).
 *
 * Uygulama TRY/USD/EUR işlem girişine izin veriyor ama özet hesapları `currency`'yi
 * yok sayıp ham `amount` topluyordu: 1000 TRY gelir + 100 USD gider → "900 TRY".
 * Bu matematik geçersiz.
 *
 * Kur servisi ve tarihsel FX altyapısı olmadığı için dönüşüm YAPILMAZ. Seçilen politika:
 * bütün özet/analiz/bütçe hesapları profilin varsayılan para birimine FİLTRELENİR.
 * Diğer para birimlerindeki işlemler silinmez, değiştirilmez ve listede kendi
 * para birimiyle görünmeye devam eder — yalnızca toplamların dışında kalır.
 *
 * Bu yüzden hesaplama fonksiyonlarında `currency` parametresi ZORUNLUDUR: opsiyonel
 * olsaydı unutulan bir çağrı sessizce eski yanlış davranışa düşerdi.
 */
export function filterByCurrency(
  transactions: Transaction[],
  currency: Currency
): Transaction[] {
  return transactions.filter((tx) => tx.currency === currency);
}

/**
 * Verilen işlemler arasında özet dışında kalan (farklı para birimli) kayıt var mı?
 * UI bunu kullanıp "özetler yalnızca X cinsindendir" açıklamasını yalnızca gerçekten
 * gerektiğinde gösterir.
 */
export function hasOtherCurrencies(
  transactions: Transaction[],
  currency: Currency
): boolean {
  return transactions.some((tx) => tx.currency !== currency);
}

/** Uygulamanın desteklediği para birimleri — seçici/filtre sıralaması bunu izler. */
const CURRENCY_ORDER: readonly Currency[] = SUPPORTED_CURRENCIES;

/**
 * Verilen kayıtlarda gerçekten bulunan para birimleri (sabit sırada: TRY, USD, EUR, ardından diğerleri).
 * Raporlama para birimi seçicisinin görünürlüğü ve seçenekleri buradan türetilir: uzunluğu
 * ≥ 2 ise seçici gösterilir, aksi halde tek-para-birimi deneyimi hiç değişmez. Transaction ve
 * Subscription ortak `currency` alanına sahip olduğu için ikisinde de çalışır (ek sorgu açmaz).
 */
export function distinctCurrencies(items: { currency: Currency }[]): Currency[] {
  const present = new Set(items.map((i) => i.currency));
  return CURRENCY_ORDER.filter((c) => present.has(c));
}

/**
 * Seçili para birimi dışındaki giderlerin para birimi başına toplamı (çok kayıttan aza). Ücretsiz
 * görünümde "Diğer: 120 USD · 30 EUR" satırı için: hiçbir kayıt sessizce dışarıda kalmaz.
 */
export function expenseByOtherCurrency(
  transactions: Transaction[],
  currency: Currency
): { currency: Currency; amount: number }[] {
  const sums = new Map<Currency, number>();
  for (const tx of transactions) {
    if (tx.kind !== 'expense' || tx.currency === currency) continue;
    sums.set(tx.currency, (sums.get(tx.currency) ?? 0) + tx.amount);
  }
  return [...sums.entries()]
    .map(([c, amount]) => ({ currency: c, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Özet görünümü: tek para birimi ya da "Tümü". Tümü'nde ücretsiz kullanıcı her para biriminin
 * toplamını ayrı görür; Premium kullanıcı ana para birimine kurla çevrilmiş tek toplamı (≈).
 */
export type ViewCurrency = Currency | 'ALL';

/**
 * Hangi toplam gösterilecek (saf, test edilebilir):
 *  - "Tümü" en az iki para birimi varken (ücretsiz: ayrı toplamlar, Premium: birleşik ≈ toplam).
 *  - Seçili para biriminde kayıt yoksa ana para birimi; o da yoksa en çok kaydı olan para birimi
 *    (eskiden seçici boş, toplamlar 0 görünüyordu).
 */
export function resolveView(p: {
  view: ViewCurrency | null;
  main: Currency;
  available: Currency[];
  dominant: Currency | null;
  /** Eski çağrılarla uyum için; artık "Tümü"yü kısıtlamaz. */
  premium?: boolean;
}): ViewCurrency {
  const fallback: Currency =
    p.available.length === 0 || p.available.includes(p.main) ? p.main : (p.dominant ?? p.main);
  if (p.view === 'ALL') return p.available.length >= 2 ? 'ALL' : fallback;
  if (p.view && p.available.includes(p.view)) return p.view;
  return fallback;
}

/** En çok kaydı olan para birimi. */
export function dominantCurrency(items: { currency: Currency }[]): Currency | null {
  const counts = new Map<Currency, number>();
  for (const i of items) counts.set(i.currency, (counts.get(i.currency) ?? 0) + 1);
  let best: Currency | null = null;
  let max = 0;
  for (const [c, n] of counts) {
    if (n > max) {
      best = c;
      max = n;
    }
  }
  return best;
}
