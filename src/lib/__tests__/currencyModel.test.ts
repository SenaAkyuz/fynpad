import { computeBudgetStatus } from '@/lib/budgets';
import { legacyFallback, regionCurrency, suggestedCurrencies } from '@/lib/currencies';
import { dominantCurrency, expenseByOtherCurrency, resolveView } from '@/lib/currencyScope';
import {
  convertOn,
  convertTransactions,
  effectiveDate,
  parseEcbSeries,
  seriesRange,
  type FxSeries,
} from '@/lib/fxHistory';
import type { CategoryBudget, Transaction } from '@/types';

const tx = (p: Partial<Transaction>): Transaction =>
  ({
    id: Math.random().toString(36),
    userId: 'u',
    categoryId: 'food',
    amount: 10,
    currency: 'TRY',
    kind: 'expense',
    date: '2026-11-03',
    note: null,
    recurringRuleId: null,
    accountId: null,
    ...p,
  }) as Transaction;

const series: FxSeries = parseEcbSeries([
  { date: '2026-11-02', base: 'EUR', quote: 'TRY', rate: 50 },
  { date: '2026-11-02', base: 'EUR', quote: 'USD', rate: 1.25 },
  { date: '2026-11-03', base: 'EUR', quote: 'TRY', rate: 40 },
  { date: '2026-11-03', base: 'EUR', quote: 'USD', rate: 1 },
]);

describe('fxHistory: işlem tarihindeki kur', () => {
  it('hafta sonu/tatilde son iş gününün kuru, aralık öncesinde ilk kur', () => {
    expect(effectiveDate(series, '2026-11-08')).toBe('2026-11-03');
    expect(effectiveDate(series, '2026-11-02')).toBe('2026-11-02');
    expect(effectiveDate(series, '2026-10-01')).toBe('2026-11-02');
  });

  it('çapraz kur EUR üzerinden ve tarihe göre', () => {
    expect(convertOn(10, 'USD', 'TRY', '2026-11-02', series)).toBe(400); // 10/1.25*50
    expect(convertOn(10, 'USD', 'TRY', '2026-11-03', series)).toBe(400); // 10/1*40
    expect(convertOn(100, 'TRY', 'EUR', '2026-11-03', series)).toBe(2.5);
    expect(convertOn(5, 'TRY', 'TRY', '2026-11-03', null)).toBe(5);
    expect(convertOn(5, 'GBP', 'TRY', '2026-11-03', series)).toBeNull();
  });

  it('dönüşüm asıl kayıtları değiştirmez; kuru olmayan kayıt sayılır, toplama girmez', () => {
    const items = [tx({ currency: 'USD', amount: 10 }), tx({ currency: 'GBP' }), tx({ amount: 7 })];
    const snapshot = JSON.stringify(items);
    const out = convertTransactions(items, 'TRY', series);
    expect(out.transactions.map((t) => [t.currency, t.amount])).toEqual([
      ['TRY', 400],
      ['TRY', 7],
    ]);
    expect(out.missing).toBe(1);
    expect(out.rateDate).toBe('2026-11-03');
    expect(JSON.stringify(items)).toBe(snapshot);
  });

  it('sorgu aralığı 7 gün geriden başlar, bugünü geçmez', () => {
    expect(seriesRange('2026-11-10', '2026-12-31', '2026-12-08')).toEqual({
      from: '2026-11-03',
      to: '2026-12-08',
    });
  });

  it('geçersiz yanıtı reddeder', () => {
    expect(() => parseEcbSeries({})).toThrow();
    expect(() => parseEcbSeries([{ date: 'x', base: 'EUR', quote: 'USD', rate: 1 }])).toThrow();
  });
});

describe('görünüm para birimi', () => {
  const base = { main: 'TRY' as const, dominant: 'USD' as const, premium: false };

  it('seçili para biriminde kayıt yoksa ana para birimine, o da yoksa en çok kayıtlıya düşer', () => {
    expect(resolveView({ ...base, view: 'EUR', available: ['TRY', 'USD'] })).toBe('TRY');
    expect(resolveView({ ...base, view: null, available: ['USD', 'EUR'] })).toBe('USD');
    expect(resolveView({ ...base, view: null, available: [] })).toBe('TRY');
  });

  it('"Tümü" en az iki para biriminde (ücretsiz ve Premium)', () => {
    expect(resolveView({ ...base, view: 'ALL', available: ['TRY', 'USD'] })).toBe('ALL');
    expect(resolveView({ ...base, view: 'ALL', available: ['TRY'] })).toBe('TRY');
    expect(resolveView({ ...base, premium: true, view: 'ALL', available: ['TRY', 'USD'] })).toBe('ALL');
    expect(resolveView({ ...base, premium: true, view: 'ALL', available: ['TRY'] })).toBe('TRY');
  });

  it('en çok kaydı olan para birimi ve diğer para birimlerindeki giderler', () => {
    const items = [tx({ currency: 'USD' }), tx({ currency: 'USD', amount: 5 }), tx({}), tx({ currency: 'EUR', kind: 'income' })];
    expect(dominantCurrency(items)).toBe('USD');
    expect(expenseByOtherCurrency(items, 'TRY')).toEqual([{ currency: 'USD', amount: 15 }]);
  });
});

describe('ana para birimi yardımcıları', () => {
  it('öneriler: ana para birimi önde, seçili değer her zaman görünür', () => {
    expect(suggestedCurrencies('GBP')).toEqual(['GBP', 'TRY', 'USD', 'EUR']);
    expect(suggestedCurrencies('TRY')).toEqual(['TRY', 'USD', 'EUR']);
    expect(suggestedCurrencies('GBP', 'JPY')).toEqual(['GBP', 'TRY', 'USD', 'JPY']);
  });

  it('bölge önerisi ve eski sürüm uyumlu varsayılan', () => {
    expect(regionCurrency('gbp')).toBe('GBP');
    expect(regionCurrency('ARS')).toBeNull();
    expect(legacyFallback('GBP')).toBe('EUR');
    expect(legacyFallback('JPY')).toBe('USD');
    expect(legacyFallback('TRY')).toBe('TRY');
  });
});

describe('bütçe: kendi para biriminde', () => {
  const budget = {
    id: 'b',
    userId: 'u',
    categoryId: 'food',
    amount: 1000,
    currency: 'TRY',
  } as unknown as CategoryBudget;
  const asOf = new Date(2026, 10, 15);

  it('başka para birimindeki harcama sayılmaz ama bildirilir', () => {
    const s = computeBudgetStatus(budget, [tx({ amount: 100 }), tx({ currency: 'USD', amount: 10 })], asOf);
    expect(s.spent).toBe(100);
    expect(s.otherCurrencyCount).toBe(1);
  });

  it('çevrilmiş harcama (Premium) bütçeye sayılır', () => {
    const converted = convertTransactions([tx({ amount: 100 }), tx({ currency: 'USD', amount: 10 })], 'TRY', series);
    const s = computeBudgetStatus(budget, converted.transactions, asOf);
    expect(s.spent).toBe(500);
    expect(s.otherCurrencyCount).toBe(0);
  });
});
