import { summarizeTransactions } from '@/components/dashboard/TransactionsSummaryCard';
import type { Currency, Transaction } from '@/types';

/** İşlemler ekranı özeti: net, listenin baskın para biriminde (filtre yoksa). */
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

describe('summarizeTransactions', () => {
  it('₺ ağırlıklı listede ana para birimi EUR olsa da özet ₺ olur', () => {
    const items = [tx('TRY', 100), tx('TRY', 50), tx('TRY', 500, 'income'), tx('EUR', 10)];
    const s = summarizeTransactions(items, 'EUR')!;
    expect(s.currency).toBe('TRY');
    expect(s.incomeCents).toBe(50000);
    expect(s.expenseCents).toBe(15000);
    expect(s.otherCount).toBe(1);
  });

  it('eşitlikte ana para birimi seçilir', () => {
    const s = summarizeTransactions([tx('TRY', 1), tx('EUR', 2)], 'EUR')!;
    expect(s.currency).toBe('EUR');
  });

  it('filtre/hesap para birimi her zaman önceliklidir', () => {
    const s = summarizeTransactions([tx('TRY', 1), tx('TRY', 1), tx('USD', 3)], 'EUR', 'USD')!;
    expect(s.currency).toBe('USD');
    expect(s.otherCount).toBe(2);
  });
});
