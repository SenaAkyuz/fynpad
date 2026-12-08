/**
 * Desteklenen para birimleri: Avrupa Merkez Bankası'nın (ECB) günlük kur yayımladığı 30 para
 * birimi (Frankfurter v2, sağlayıcı "ecb"). Kayıtlar her zaman KENDİ para biriminde saklanır;
 * dönüşüm yalnızca gösterimde yapılır.
 */
export const SUPPORTED_CURRENCIES = [
  'TRY',
  'USD',
  'EUR',
  'GBP',
  'CHF',
  'JPY',
  'CAD',
  'AUD',
  'NZD',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'ISK',
  'ILS',
  'CNY',
  'HKD',
  'SGD',
  'KRW',
  'INR',
  'IDR',
  'MYR',
  'PHP',
  'THB',
  'BRL',
  'MXN',
  'ZAR',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

/**
 * Eski uygulama sürümlerinin tanıdığı para birimleri. Profilin varsayılan (raporlama) para
 * birimi bunlarla sınırlı kalır: eski sürümde varsayılan para birimi tanınmazsa işlem eklenemezdi.
 */
export const LEGACY_CURRENCIES = ['TRY', 'USD', 'EUR'] as const;

/** Seçicilerde öne çıkanlar; kalanlar "Diğer" listesinde. */
export const COMMON_CURRENCIES = LEGACY_CURRENCIES;

/**
 * Küsurat hane sayısı. ISO 4217'de 0 haneli olanlar (JPY, KRW, ISK) tam sayıyla yazılır ve
 * yuvarlanır. HUF ve IDR'de ISO 2 hane tanımlar; günlük kullanımda küsurat nadir olsa da
 * veri kaybını önlemek için 2 hane korunur.
 */
const ZERO_DECIMAL = new Set<string>(['JPY', 'KRW', 'ISK']);

export function currencyDecimals(currency: string): 0 | 2 {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

/** Tutarı para biriminin hassasiyetine yuvarlar (yarım yukarı, kayan nokta hatasına dayanıklı). */
export function roundForCurrency(amount: number, currency: string): number {
  const f = currencyDecimals(currency) === 0 ? 1 : 100;
  const v = Math.round(Number((amount * f).toFixed(6))) / f;
  return v === 0 ? 0 : v;
}

/**
 * Ondalık hane sınırı: JPY/KRW/ISK gibi küsuratsız para birimlerinde ayraç yazılamaz, diğerlerinde
 * ilk ayraçtan sonra en fazla 2 hane kalır (fazlası yok sayılır, yuvarlama yapılmaz).
 */
export function limitDecimals(text: string, decimals: number): string {
  const i = text.search(/[.,]/);
  if (i < 0) return text;
  if (decimals === 0) return text.replace(/[.,]/g, '');
  return (
    text.slice(0, i + 1) +
    text
      .slice(i + 1)
      .replace(/[.,]/g, '')
      .slice(0, decimals)
  );
}

export function isSupportedCurrency(c: string): c is SupportedCurrency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(c);
}

const SYMBOLS: Partial<Record<SupportedCurrency, string>> = {
  TRY: '₺',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  KRW: '₩',
  INR: '₹',
  ILS: '₪',
  PHP: '₱',
  THB: '฿',
  PLN: 'zł',
  BRL: 'R$',
  ZAR: 'R',
};

/** Kısa sembol; yaygın sembolü olmayanlarda ISO kodu + boşluk ("CHF "). */
export function symbolOf(currency: string): string {
  return SYMBOLS[currency as SupportedCurrency] ?? `${currency} `;
}
