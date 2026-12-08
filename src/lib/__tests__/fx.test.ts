import { currencyDecimals, limitDecimals, roundForCurrency } from '@/lib/currencies';
import { convert, parseEcbRates } from '@/lib/fx';
import { combineHistory, combineNetWorth, type NetWorthLine } from '@/lib/netWorth';

const sample = [
  { date: '2026-12-08', base: 'EUR', quote: 'USD', rate: 1.08 },
  { date: '2026-12-08', base: 'EUR', quote: 'TRY', rate: 37.5 },
  { date: '2026-12-08', base: 'EUR', quote: 'JPY', rate: 162.37 },
  { date: '2026-12-08', base: 'EUR', quote: 'GBP', rate: 0.8349 },
  { date: '2026-12-08', base: 'EUR', quote: 'EUR', rate: 1.0 },
  { date: '2026-12-08', base: 'EUR', quote: 'XAU', rate: 0.0004 }, // desteklenmeyen: yok sayılır
  { date: '2026-12-08', base: 'EUR', quote: 'CHF', rate: -1 }, // geçersiz: yok sayılır
];

describe('parseEcbRates', () => {
  it('doğrular ve tarihi alır', () => {
    const fx = parseEcbRates(sample);
    expect(fx.date).toBe('2026-12-08');
    expect(fx.rates).toEqual({ EUR: 1, USD: 1.08, TRY: 37.5, JPY: 162.37, GBP: 0.8349 });
  });
  it('bozuk yanıt reddedilir', () => {
    expect(() => parseEcbRates({ error: 'x' })).toThrow('fx_invalid_response');
    expect(() => parseEcbRates([])).toThrow('fx_invalid_response');
  });
});

describe('convert ve hassasiyet', () => {
  const fx = parseEcbRates(sample);
  it('çapraz kur EUR üzerinden; kuruşa yuvarlama', () => {
    expect(convert(100, 'USD', 'TRY', fx)).toBe(3472.22); // 100 × 37.5 / 1.08 = 3472.2222…
    expect(convert(10, 'EUR', 'USD', fx)).toBe(10.8);
    expect(convert(5, 'TRY', 'TRY', fx)).toBe(5);
  });
  it('sıfır haneli para birimi tam sayıya yuvarlanır', () => {
    expect(currencyDecimals('JPY')).toBe(0);
    expect(convert(10, 'EUR', 'JPY', fx)).toBe(1624); // 1623.7
    expect(roundForCurrency(1.005, 'TRY')).toBe(1.01);
    expect(roundForCurrency(2.5, 'JPY')).toBe(3);
  });
  it('kuru olmayan para birimi null', () => {
    expect(convert(1, 'CHF', 'TRY', fx)).toBeNull();
    expect(convert(1, 'USD', 'TRY', null)).toBeNull();
  });
});

describe('combineNetWorth', () => {
  const fx = parseEcbRates(sample);
  const line = (
    currency: NetWorthLine['currency'],
    assets: number,
    debt: number
  ): NetWorthLine => ({
    currency,
    accountAssetsCents: assets,
    receivableCents: 0,
    accountDebtCents: debt,
    installmentCents: 0,
    payableCents: 0,
    assetsCents: assets,
    liabilitiesCents: debt,
    netCents: assets - debt,
  });
  it('kalem kalem çevirir; kuru olmayanı bildirir', () => {
    const { line: all, missing } = combineNetWorth(
      [line('TRY', 100000, 20000), line('USD', 10000, 0), line('CHF', 5000, 0)],
      'TRY',
      fx
    );
    expect(missing).toEqual(['CHF']);
    expect(all.accountAssetsCents).toBe(100000 + 347222);
    expect(all.netCents).toBe(100000 + 347222 - 20000);
  });
  it('geçmiş serileri aynı ay sonlarında toplar', () => {
    const h = combineHistory(
      [
        {
          currency: 'TRY',
          points: [
            { date: '2026-11-30', netCents: 100 },
            { date: '2026-12-08', netCents: 200 },
          ],
        },
        {
          currency: 'EUR',
          points: [
            { date: '2026-11-30', netCents: 100 },
            { date: '2026-12-08', netCents: 100 },
          ],
        },
      ],
      'TRY',
      fx
    );
    expect(h).toEqual([
      { date: '2026-11-30', netCents: 100 + 3750 },
      { date: '2026-12-08', netCents: 200 + 3750 },
    ]);
  });
});

describe('limitDecimals', () => {
  it('küsuratsız para biriminde ayraç atılır, diğerlerinde en fazla 2 hane', () => {
    expect(limitDecimals('1.500', 0)).toBe('1500');
    expect(limitDecimals('12,345', 2)).toBe('12,34');
    expect(limitDecimals('12,3.4', 2)).toBe('12,34');
    expect(limitDecimals('99', 2)).toBe('99');
  });
});
