import { formatCompactCurrency, formatCurrency, roundToWholeUnits } from '@/lib/format';
import type { Currency, Locale } from '@/types';

/**
 * Ondalıksız gösterim tek kurala bağlı: yarım sıfırdan uzağa, ASLA kesme.
 * Eskiden AmountText `hideDecimals` ondalığı kesiyordu (2253,72 → "2.253"), donut merkezi
 * (formatCompactCurrency) yuvarlıyordu ("2.254") — aynı tutar iki farklı sayı görünüyordu.
 */

/** AmountText hideDecimals'in ürettiği metin: yuvarlanmış tutar + ondalık kuyruğu atılmış. */
function wholeAmountText(amount: number, currency: Currency, locale: Locale): string {
  const value = roundToWholeUnits(amount, currency);
  const formatted = formatCurrency(Math.abs(value), currency, locale);
  const sep = locale === 'tr' ? ',' : '.';
  const idx = formatted.lastIndexOf(sep);
  const head = idx > 0 ? formatted.slice(0, idx) : formatted;
  const tail = idx > 0 ? formatted.slice(idx).replace(/^[.,]\d+/, '') : '';
  return `${value < 0 ? '-' : ''}${head}${tail}`;
}

/** Yalnızca rakam + grup ayracı (sembol/boşluk bağımsız karşılaştırma için). */
const digits = (s: string) => s.replace(/[^\d.,-]/g, '');

describe('roundToWholeUnits — yarım sıfırdan uzağa, kesme yok', () => {
  it('ondalık kesilmez, yuvarlanır', () => {
    expect(roundToWholeUnits(2253.72, 'EUR')).toBe(2254);
    expect(roundToWholeUnits(2253.49, 'EUR')).toBe(2253);
    expect(roundToWholeUnits(0.99, 'TRY')).toBe(1);
  });

  it('0,5 sınırı: yarım sıfırdan uzağa', () => {
    expect(roundToWholeUnits(2253.5, 'TRY')).toBe(2254);
    expect(roundToWholeUnits(0.5, 'USD')).toBe(1);
    expect(roundToWholeUnits(-0.5, 'USD')).toBe(-1);
    expect(roundToWholeUnits(-2253.5, 'EUR')).toBe(-2254);
    expect(roundToWholeUnits(0.49, 'USD')).toBe(0);
  });

  it('negatif tutarlar simetrik', () => {
    expect(roundToWholeUnits(-2253.72, 'EUR')).toBe(-2254);
    expect(roundToWholeUnits(-2253.49, 'EUR')).toBe(-2253);
  });

  it('kayan nokta artığı yarımı aşağı çekmez (ekranda 2.253,50 görünen → 2.254)', () => {
    const sum = 2253.2 + 0.3; // 2253.4999999999995
    expect(formatCurrency(sum, 'EUR', 'tr')).toContain('2.253,50');
    expect(roundToWholeUnits(sum, 'EUR')).toBe(2254);
  });

  it('sıfıra yuvarlanan negatif → 0 (−0 yok)', () => {
    expect(Object.is(roundToWholeUnits(-0.4, 'TRY'), 0)).toBe(true);
    expect(Object.is(roundToWholeUnits(0, 'TRY'), 0)).toBe(true);
  });
});

describe('formatCompactCurrency — yuvarlama', () => {
  it('2253,72 → 2.254 (tr) / 2,254 (en)', () => {
    expect(formatCompactCurrency(2253.72, 'EUR', 'tr')).toBe('€2.254');
    expect(formatCompactCurrency(2253.72, 'USD', 'en')).toBe('$2,254');
    expect(formatCompactCurrency(2253.72, 'TRY', 'tr')).toBe('₺2.254');
  });

  it('negatif ve 0,5 sınırı', () => {
    expect(formatCompactCurrency(-2253.72, 'TRY', 'tr')).toBe('-₺2.254');
    expect(formatCompactCurrency(-2253.5, 'USD', 'en')).toBe('-$2,254');
    expect(formatCompactCurrency(2253.5, 'USD', 'en')).toBe('$2,254');
    expect(formatCompactCurrency(2253.49, 'EUR', 'en')).toBe('€2,253');
    expect(formatCompactCurrency(-0.4, 'TRY', 'tr')).toBe('₺0');
  });
});

describe('AmountText hideDecimals ile compact gösterim aynı tam sayıyı verir', () => {
  const cases: [number, Currency, Locale, string][] = [
    [2253.72, 'EUR', 'tr', '2.254'],
    [2253.72, 'EUR', 'en', '2,254'],
    [2253.72, 'TRY', 'tr', '2.254'],
    [2253.72, 'TRY', 'en', '2,254'],
    [2253.72, 'USD', 'tr', '2.254'],
    [2253.72, 'USD', 'en', '2,254'],
    [2253.5, 'EUR', 'tr', '2.254'],
    [2253.49, 'USD', 'en', '2,253'],
    [-2253.72, 'TRY', 'tr', '-2.254'],
    [-0.5, 'USD', 'en', '-1'],
    [0.5, 'EUR', 'tr', '1'],
  ];

  it.each(cases)('%p %s %s → %s', (amount, currency, locale, expected) => {
    const text = wholeAmountText(amount, currency, locale);
    expect(digits(text)).toBe(expected);
    expect(digits(formatCompactCurrency(amount, currency, locale))).toBe(expected);
    // Kuyrukta ondalık kalmaz; sonda sembollü biçimde sembol korunur ("2.254 €").
    expect(text).not.toMatch(/[.,]\d{2}(\D|$)/);
  });

  it('sembol korunur; metin yuvarlanmış tutarın tam biçimiyle aynı (yalnızca ",00" atılır)', () => {
    expect(wholeAmountText(2253.72, 'EUR', 'tr')).toBe(
      formatCurrency(2254, 'EUR', 'tr').replace(/,00/, '')
    );
    expect(wholeAmountText(2253.72, 'USD', 'en')).toBe('$2,254');
  });
});

describe('para birimi sembolü tek kural', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { formatCurrency, formatCurrencyWhole } = require('@/lib/format') as typeof import('@/lib/format');

  it('en dilinde TRY kodla değil sembolle yazılır (kısaltılmış gösterimle aynı)', () => {
    expect(formatCurrency(2050, 'TRY', 'en')).toBe('₺2,050.00');
    expect(formatCurrencyWhole(-2050, 'TRY', 'en')).toBe('-₺2,050');
  });

  it('sembolü olmayan para birimi kodla kalır; tr biçimi değişmez', () => {
    expect(formatCurrency(5, 'CHF', 'en')).toContain('CHF');
    expect(formatCurrency(12347.5, 'TRY', 'tr')).toBe('₺12.347,50');
  });
});
