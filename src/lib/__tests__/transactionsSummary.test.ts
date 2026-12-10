import { convertTransactions, type FxSeries } from '@/lib/fxHistory';
import { summarizeTransactions, totalsByCurrency } from '@/lib/transactionsSummary';
import type { Currency, Transaction } from '@/types';

/** İşlemler ekranı özeti: ortak para birimi kuralı (seçili → o; "Tümü" → ayrı ya da Premium ≈). */
let seq = 0;
function tx(currency: Currency, amount: number, kind: 'income' | 'expense' = 'expense'): Transaction {
  seq += 1;
  return {
    id: `tx_${seq}`,
    userId: 'u1',
    categoryId: 'food',
    amount,
    currency,
    kind,
    date: '2026-12-05',
    note: null,
    recurringRuleId: null,
    accountId: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

// 1 EUR = 40 TRY = 1.25 USD.
const SERIES: FxSeries = {
  dates: ['2026-12-05'],
  byDate: { '2026-12-05': { EUR: 1, TRY: 40, USD: 1.25 } },
};

describe('summarizeTransactions', () => {
  const mixed = [tx('TRY', 100), tx('TRY', 50), tx('TRY', 500, 'income'), tx('EUR', 10)];

  it('"Tümü" + ücretsiz: baskın para birimi seçilmez, her para birimi ayrı satırda', () => {
    const s = summarizeTransactions({ items: mixed, main: 'EUR' })!;
    expect(s.mode).toBe('perCurrency');
    if (s.mode !== 'perCurrency') return;
    // Ana para birimi önce.
    expect(s.rows).toEqual([
      { currency: 'EUR', incomeCents: 0, expenseCents: 1000 },
      { currency: 'TRY', incomeCents: 50000, expenseCents: 15000 },
    ]);
  });

  it('"Tümü" + Premium: işlem tarihindeki kurla ana para biriminde tek toplam', () => {
    const converted = convertTransactions(mixed, 'EUR', SERIES);
    const s = summarizeTransactions({ items: mixed, main: 'EUR', converted })!;
    expect(s.mode).toBe('converted');
    if (s.mode !== 'converted') return;
    expect(s.currency).toBe('EUR');
    expect(s.incomeCents).toBe(1250); // 500 ₺ / 40
    expect(s.expenseCents).toBe(375 + 1000); // 150 ₺ / 40 + 10 €
    expect(s.missing).toBe(0);
    expect(s.rateDate).toBe('2026-12-05');
  });

  it('kuru bulunamayan kayıt toplam dışında kalır ve sayılır', () => {
    const items = [tx('EUR', 10), tx('USD', 5)];
    const s = summarizeTransactions({
      items,
      main: 'EUR',
      converted: convertTransactions(items, 'EUR', {
        dates: ['2026-12-05'],
        byDate: { '2026-12-05': { EUR: 1 } },
      }),
    })!;
    expect(s.mode === 'converted' && s.missing).toBe(1);
    expect(s.mode === 'converted' && s.expenseCents).toBe(1000);
  });

  it('seçili para birimi (filtre/hesap) her zaman tek başına özetlenir', () => {
    const s = summarizeTransactions({
      items: [tx('TRY', 1), tx('TRY', 1), tx('USD', 3)],
      main: 'EUR',
      preferred: 'USD',
    });
    expect(s).toEqual({
      mode: 'single',
      currency: 'USD',
      incomeCents: 0,
      expenseCents: 300,
      otherCount: 2,
    });
  });

  it('listede tek para birimi varsa o gösterilir (kur gerekmez)', () => {
    const s = summarizeTransactions({ items: [tx('TRY', 1), tx('TRY', 2, 'income')], main: 'EUR' })!;
    expect(s.mode === 'single' && s.currency).toBe('TRY');
  });

  it('boş liste → null', () => {
    expect(summarizeTransactions({ items: [], main: 'EUR' })).toBeNull();
  });
});

describe('totalsByCurrency', () => {
  it('ana para birimi önce, sonra kayıt sayısına göre', () => {
    const rows = totalsByCurrency([tx('USD', 1), tx('TRY', 1), tx('TRY', 1), tx('EUR', 1)], 'EUR');
    expect(rows.map((r) => r.currency)).toEqual(['EUR', 'TRY', 'USD']);
  });
});
