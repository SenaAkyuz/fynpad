import {
  accountHistory,
  computeAccountBalances,
  createTransfer,
  creditCardSummary,
  filterTransactionsByAccount,
  totalsByCurrency,
} from '@/lib/accounts';
import { fromCents, sumCents, toCents } from '@/lib/money';
import { createTransferOwned, deleteTransferOwned } from '@/lib/ownedMutations';
import { supabase } from '@/lib/supabase';
import { getTotals, listTransactions } from '@/lib/transactions';
import type { Account, Transfer } from '@/types/account';
import type { Currency, Transaction } from '@/types';

/**
 * Hesaplar/transfer (0017) regresyon testleri: kuruş aritmetiği, bakiye, kredi kartı
 * ayrıştırması, transferlerin gelir/gidere girmemesi, eski sürüm kayıtları, çevrimdışı tekrar
 * ve kullanıcılar arası izolasyon. DB tarafı: supabase/tests/0017_accounts_transfers.test.sql.
 */

const NOW = '2026-12-01T00:00:00Z';

function account(over: Partial<Account> & Pick<Account, 'id'>): Account {
  return {
    userId: 'u1',
    name: 'Hesap',
    type: 'bank',
    currency: 'TRY',
    openingBalance: 0,
    iconKey: null,
    creditLimit: null,
    statementDay: null,
    dueDay: null,
    isDefault: false,
    sortOrder: 0,
    archivedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

let seq = 0;
function tx(over: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `tx_${seq}`,
    userId: 'u1',
    categoryId: 'cat',
    amount: 0,
    currency: 'TRY' as Currency,
    kind: 'expense',
    date: '2026-11-10',
    note: null,
    recurringRuleId: null,
    accountId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

function transfer(
  over: Partial<Transfer> & Pick<Transfer, 'fromAccountId' | 'toAccountId'>
): Transfer {
  seq += 1;
  return {
    id: `tr_${seq}`,
    userId: 'u1',
    fromAmount: 0,
    toAmount: 0,
    date: '2026-11-11',
    note: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

describe('money (kuruş aritmetiği)', () => {
  it('kayan nokta hatası üretmez', () => {
    expect(0.1 + 0.2).not.toBe(0.3); // JS gerçeği
    expect(fromCents(sumCents([0.1, 0.2]))).toBe(0.3);
    expect(fromCents(sumCents([19.99, 0.01, 0.1, 0.2]))).toBe(20.3);
  });

  it('sınır değerleri doğru yuvarlar', () => {
    expect(toCents(1.005)).toBe(101);
    expect(toCents('1000.10')).toBe(100010);
    expect(toCents(-120)).toBe(-12000);
    expect(toCents('abc')).toBe(0);
    expect(toCents(9999999999999.99)).toBe(999999999999999);
    expect(Object.is(fromCents(0), 0)).toBe(true);
  });
});

describe('computeAccountBalances', () => {
  const cash = account({ id: 'cash', isDefault: true, type: 'cash' });
  const usd = account({ id: 'usd', isDefault: true, type: 'cash', currency: 'USD' });
  const bank = account({ id: 'bank', openingBalance: 500 });
  const card = account({
    id: 'card',
    type: 'credit_card',
    openingBalance: -120,
    creditLimit: 1000,
  });

  it('başlangıç + gelir − gider ± transfer (kuruş tam)', () => {
    const balances = computeAccountBalances(
      [cash, bank, card],
      [
        tx({ accountId: 'bank', kind: 'income', amount: 0.1 }),
        tx({ accountId: 'bank', kind: 'income', amount: 0.2 }),
        tx({ accountId: 'card', kind: 'expense', amount: 79.99 }),
      ],
      [transfer({ fromAccountId: 'bank', toAccountId: 'card', fromAmount: 150, toAmount: 150 })]
    );
    expect(balances.get('bank')!.balanceCents).toBe(50000 + 30 - 15000);
    expect(balances.get('card')!.balanceCents).toBe(-12000 - 7999 + 15000);
    expect(balances.get('cash')!.balanceCents).toBe(0);
    expect(balances.get('bank')!.activityCount).toBe(3);
  });

  it('eski sürüm / çevrimdışı (accountId null) işlemi o para biriminin varsayılan hesabına sayar', () => {
    const balances = computeAccountBalances(
      [cash, usd, bank],
      [
        tx({ accountId: null, kind: 'income', amount: 1000.1, currency: 'TRY' }),
        tx({ accountId: null, kind: 'expense', amount: 40, currency: 'USD' }),
      ],
      []
    );
    expect(balances.get('cash')!.balanceCents).toBe(100010);
    expect(balances.get('usd')!.balanceCents).toBe(-4000);
    expect(balances.get('bank')!.balanceCents).toBe(50000);
  });

  it('farklı para birimli transfer iki tarafı kendi tutarıyla etkiler', () => {
    const balances = computeAccountBalances(
      [cash, usd],
      [],
      [transfer({ fromAccountId: 'usd', toAccountId: 'cash', fromAmount: 10, toAmount: 345.67 })]
    );
    expect(balances.get('usd')!.balanceCents).toBe(-1000);
    expect(balances.get('cash')!.balanceCents).toBe(34567);
  });

  it('bilinmeyen hesaba ait kayıtları (başka kullanıcı / silinmiş) yok sayar', () => {
    const balances = computeAccountBalances(
      [bank],
      [tx({ accountId: 'someone-else', amount: 999 })],
      [transfer({ fromAccountId: 'x', toAccountId: 'y', fromAmount: 5, toAmount: 5 })]
    );
    expect(balances.get('bank')!.balanceCents).toBe(50000);
    expect(balances.size).toBe(1);
  });
});

describe('transferler gelir/gider değildir', () => {
  it('getTotals yalnızca işlemleri toplar; transferler raporu etkilemez', () => {
    const txs = [tx({ kind: 'income', amount: 1000 }), tx({ kind: 'expense', amount: 250.25 })];
    const before = getTotals(txs, 'TRY');
    // Transfer listesi raporlama fonksiyonlarına hiç verilmez; bakiye ise değişir.
    const balances = computeAccountBalances(
      [account({ id: 'a', isDefault: true }), account({ id: 'b' })],
      txs,
      [transfer({ fromAccountId: 'a', toAccountId: 'b', fromAmount: 300, toAmount: 300 })]
    );
    expect(getTotals(txs, 'TRY')).toEqual(before);
    expect(before.net).toBeCloseTo(749.75, 10);
    expect(balances.get('a')!.balanceCents + balances.get('b')!.balanceCents).toBe(74975);
  });
});

describe('filterTransactionsByAccount', () => {
  const main = account({ id: 'main', isDefault: true });
  const card = account({ id: 'card', type: 'credit_card' });
  const eurMain = account({ id: 'eur', currency: 'EUR', isDefault: true });
  const list = [
    tx({ id: 'a', accountId: 'main', amount: 10 }),
    tx({ id: 'b', accountId: null, amount: 20 }), // eski/çevrimdışı → TRY varsayılanı
    tx({ id: 'c', accountId: 'card', amount: 30 }),
    tx({ id: 'd', accountId: null, currency: 'EUR', amount: 5 }),
  ];

  it('hesabı boş işlemleri para biriminin varsayılan hesabına sayar', () => {
    expect(filterTransactionsByAccount(list, main).map((t) => t.id)).toEqual(['a', 'b']);
    expect(filterTransactionsByAccount(list, eurMain).map((t) => t.id)).toEqual(['d']);
  });

  it('varsayılan olmayan hesap yalnızca kendi işlemlerini görür', () => {
    expect(filterTransactionsByAccount(list, card).map((t) => t.id)).toEqual(['c']);
  });

  it('süzülen liste hesap bakiyesiyle tutarlıdır', () => {
    const balances = computeAccountBalances([main, card, eurMain], list, []);
    for (const acc of [main, card, eurMain]) {
      const cents = sumCents(filterTransactionsByAccount(list, acc).map((t) => -t.amount));
      expect(balances.get(acc.id)?.balanceCents).toBe(cents);
    }
  });
});

describe('creditCardSummary', () => {
  const card = account({ id: 'c', type: 'credit_card', creditLimit: 1000 });

  it('borç ve kullanılabilir limit', () => {
    expect(creditCardSummary(card, -25050)).toEqual({
      debtCents: 25050,
      creditCents: 0,
      availableCents: 74950,
      overLimitCents: 0,
    });
  });

  it('limit aşımı: kullanılabilir 0, aşım ayrı', () => {
    expect(creditCardSummary(card, -120000)).toMatchObject({
      availableCents: 0,
      overLimitCents: 20000,
    });
  });

  it('fazla ödeme borç değil alacaktır', () => {
    expect(creditCardSummary(card, 5000)).toMatchObject({
      debtCents: 0,
      creditCents: 5000,
      availableCents: 100000,
    });
  });

  it('limit tanımsızsa kullanılabilir limit null', () => {
    expect(creditCardSummary({ ...card, creditLimit: null }, -100).availableCents).toBeNull();
  });
});

describe('totalsByCurrency', () => {
  it('para birimlerini karıştırmaz, kart borcunu ayrı tutar, arşivliyi saymaz', () => {
    const accounts = [
      account({ id: 'a', type: 'cash' }),
      account({ id: 'card', type: 'credit_card' }),
      account({ id: 'usd', currency: 'USD' }),
      account({ id: 'old', archivedAt: NOW }),
    ];
    const balances = new Map([
      ['a', { balanceCents: 10000, activityCount: 1 }],
      ['card', { balanceCents: -3000, activityCount: 1 }],
      ['usd', { balanceCents: 500, activityCount: 1 }],
      ['old', { balanceCents: 99999, activityCount: 1 }],
    ]);
    const totals = totalsByCurrency(accounts, balances);
    expect(totals).toEqual([
      { currency: 'TRY', assetsCents: 10000, liabilitiesCents: 3000, netCents: 7000 },
      { currency: 'USD', assetsCents: 500, liabilitiesCents: 0, netCents: 500 },
    ]);
  });
});

describe('accountHistory', () => {
  it('işlemleri ve transferleri yönüyle, yeniden eskiye listeler', () => {
    const bank = account({ id: 'bank' });
    const entries = accountHistory(
      bank,
      [
        tx({ accountId: 'bank', date: '2026-11-01' }),
        tx({ accountId: 'other', date: '2026-11-05' }),
      ],
      [
        transfer({ fromAccountId: 'bank', toAccountId: 'x', date: '2026-11-03' }),
        transfer({ fromAccountId: 'x', toAccountId: 'bank', date: '2026-11-04' }),
      ]
    );
    expect(entries.map((e) => (e.kind === 'transfer' ? e.direction : e.kind))).toEqual([
      'in',
      'out',
      'transaction',
    ]);
  });

  it('hesapsız eski kayıt yalnızca aynı para birimindeki varsayılan hesapta görünür', () => {
    const def = account({ id: 'def', isDefault: true });
    const legacy = tx({ accountId: null, currency: 'TRY' });
    expect(accountHistory(def, [legacy], [], 'def')).toHaveLength(1);
    const usdDef = account({ id: 'usdDef', isDefault: true, currency: 'USD' });
    expect(accountHistory(usdDef, [legacy], [], 'usdDef')).toHaveLength(0);
  });
});

// ───────────────────────── Supabase sınırı ─────────────────────────

function sessionOf(userId: string | null) {
  return Promise.resolve({
    data: { user: userId ? ({ id: userId } as never) : null },
    error: null,
  } as never);
}

/** from(...).insert/select/eq/single zincirini taklit eder. */
function chain(result: { data: unknown; error: unknown }) {
  const c: Record<string, jest.Mock> = {};
  for (const m of ['insert', 'select', 'eq', 'order', 'update', 'delete']) {
    c[m] = jest.fn(() => c);
  }
  c.single = jest.fn(() => Promise.resolve(result));
  (c as unknown as { then: unknown }).then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve(result).then(resolve);
  return c;
}

afterEach(() => {
  jest.restoreAllMocks();
});

const transferRow = {
  id: '20000000-0000-0000-0000-000000000001',
  user_id: 'user-a',
  from_account_id: 'bank',
  to_account_id: 'card',
  from_amount: '150.00',
  to_amount: '150.00',
  date: '2026-11-07',
  note: null,
  created_at: NOW,
  updated_at: NOW,
};

describe('transfer servis sınırı', () => {
  it('çevrimdışı tekrar: aynı id zaten yazılmışsa (23505) mevcut kaydı döner, hata vermez', async () => {
    jest.spyOn(supabase.auth, 'getUser').mockReturnValue(sessionOf('user-a'));
    const dup = chain({ data: null, error: { code: '23505' } });
    const existing = chain({ data: transferRow, error: null });
    jest
      .spyOn(supabase, 'from')
      .mockReturnValueOnce(dup as never)
      .mockReturnValueOnce(existing as never);

    const result = await createTransfer({
      id: transferRow.id,
      fromAccountId: 'bank',
      toAccountId: 'card',
      fromAmount: 150,
      toAmount: 150,
      date: '2026-11-07',
    });
    expect(result).toMatchObject({ id: transferRow.id, fromAmount: 150, toAmount: 150 });
    expect(existing.eq).toHaveBeenCalledWith('id', transferRow.id);
  });

  it('tutarı kuruşa yuvarlayarak gönderir', async () => {
    jest.spyOn(supabase.auth, 'getUser').mockReturnValue(sessionOf('user-a'));
    const ok = chain({ data: transferRow, error: null });
    jest.spyOn(supabase, 'from').mockReturnValue(ok as never);
    await createTransfer({
      id: transferRow.id,
      fromAccountId: 'bank',
      toAccountId: 'card',
      fromAmount: 0.1 + 0.2,
      toAmount: 0.1 + 0.2,
      date: '2026-11-07',
    });
    expect(ok.insert).toHaveBeenCalledWith(
      expect.objectContaining({ from_amount: 0.3, to_amount: 0.3 })
    );
  });

  it('izolasyon: başka kullanıcının kuyruktaki transferi bu oturumda DB’ye gitmez', async () => {
    jest.spyOn(supabase.auth, 'getUser').mockReturnValue(sessionOf('user-b'));
    const fromSpy = jest.spyOn(supabase, 'from');
    await expect(
      createTransferOwned({
        ownerUserId: 'user-a',
        id: transferRow.id,
        fromAccountId: 'bank',
        toAccountId: 'card',
        fromAmount: 1,
        toAmount: 1,
        date: '2026-11-07',
      })
    ).rejects.toThrow('MUTATION_OWNER_MISMATCH');
    await expect(deleteTransferOwned({ ownerUserId: 'user-a', id: 'x' })).rejects.toThrow(
      'MUTATION_OWNER_MISMATCH'
    );
    expect(fromSpy).not.toHaveBeenCalled();
  });
});

describe('eski şema uyumu', () => {
  it('account_id sütunu olmayan (0017 öncesi) satır accountId=null olarak okunur', async () => {
    const legacyRow = {
      id: 't1',
      user_id: 'u1',
      category_id: 'c',
      amount: '12.30',
      currency: 'EUR',
      kind: 'expense',
      date: '2026-11-05',
      note: null,
      recurring_rule_id: null,
      created_at: NOW,
      updated_at: NOW,
    };
    jest
      .spyOn(supabase, 'from')
      .mockReturnValue(chain({ data: [legacyRow], error: null }) as never);
    const [row] = await listTransactions();
    expect(row.accountId).toBeNull();
    expect(row.amount).toBe(12.3);
  });
});
