import { accountFlowsById, computeAccountBalances } from '@/lib/accounts';
import {
  cardDueAmountCents,
  cardLimit,
  cardStatement,
  firstDayAfter,
  lastDayBefore,
} from '@/lib/creditCards';
import {
  debtAccountFlows,
  debtTotalsByCurrency,
  paidByDebt,
  debtRemainingCents,
} from '@/lib/debts';
import {
  installmentDueDate,
  splitInstallments,
  unpostedByAccount,
  unpostedRemainingCents,
  upcomingInstallments,
} from '@/lib/installments';
import { computeNetWorth, netWorthHistory, type NetWorthInput } from '@/lib/netWorth';
import { computeSafeToSpend, plannedItemsBetween } from '@/lib/planning';
import type { Account, Transfer } from '@/types/account';
import type { Debt, DebtPayment } from '@/types/debt';
import type { InstallmentPlan } from '@/types/installment';
import type { Transaction } from '@/types/transaction';

const ts = '2026-01-01T00:00:00Z';

function account(p: Partial<Account> & Pick<Account, 'id'>): Account {
  return {
    userId: 'u',
    name: p.id,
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
    createdAt: ts,
    updatedAt: ts,
    ...p,
  };
}

function tx(p: Partial<Transaction> & Pick<Transaction, 'id' | 'amount' | 'date'>): Transaction {
  return {
    userId: 'u',
    categoryId: 'food',
    currency: 'TRY',
    kind: 'expense',
    note: null,
    recurringRuleId: null,
    accountId: null,
    createdAt: ts,
    updatedAt: ts,
    ...p,
  };
}

function plan(p: Partial<InstallmentPlan> & Pick<InstallmentPlan, 'id'>): InstallmentPlan {
  return {
    userId: 'u',
    accountId: 'card',
    categoryId: 'tech',
    currency: 'TRY',
    totalAmount: 1000,
    installmentCount: 3,
    purchaseDate: '2026-11-30',
    note: null,
    status: 'active',
    generatedCount: 0,
    postedAmount: 0,
    refundedAmount: 0,
    endedOn: null,
    createdAt: ts,
    updatedAt: ts,
    ...p,
  };
}

function debt(p: Partial<Debt> & Pick<Debt, 'id' | 'amount'>): Debt {
  return {
    userId: 'u',
    direction: 'lent',
    personName: 'Ali',
    currency: 'TRY',
    accountId: null,
    startDate: '2026-10-01',
    dueDate: null,
    note: null,
    paidAmount: 0,
    settledAt: null,
    createdAt: ts,
    updatedAt: ts,
    ...p,
  };
}

function payment(
  p: Partial<DebtPayment> & Pick<DebtPayment, 'id' | 'debtId' | 'amount' | 'date'>
): DebtPayment {
  return { userId: 'u', accountId: null, note: null, createdAt: ts, ...p };
}

describe('taksit bölüşümü', () => {
  it('kuruş artığı ilk taksitte, toplam tam tutar', () => {
    expect(splitInstallments(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(splitInstallments(100, 3).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('taksit tarihi kısa ayda ayın son günü, sonraki ay günü korunur', () => {
    expect(installmentDueDate('2026-01-31', 2)).toBe('2026-02-28');
    expect(installmentDueDate('2026-01-31', 3)).toBe('2026-03-31');
    expect(installmentDueDate('2026-11-30', 4)).toBe('2027-02-28');
  });

  it('kalan taksitler sunucuyla aynı bölünür; iade kalandan düşer', () => {
    const p = plan({
      id: 'p',
      totalAmount: 1200,
      installmentCount: 6,
      generatedCount: 3,
      postedAmount: 600,
      refundedAmount: 300,
    });
    const up = upcomingInstallments(p);
    expect(up.map((x) => x.cents)).toEqual([10000, 10000, 10000]);
    expect(up.reduce((s, x) => s + x.cents, 0)).toBe(unpostedRemainingCents(p));
  });

  it('kapanmış/iptal plan kalan bırakmaz', () => {
    expect(unpostedRemainingCents(plan({ id: 'c', status: 'cancelled' }))).toBe(0);
    expect(upcomingInstallments(plan({ id: 'x', status: 'closed' }))).toEqual([]);
  });
});

describe('kredi kartı', () => {
  const card = account({
    id: 'card',
    type: 'credit_card',
    creditLimit: 10000,
    statementDay: 5,
    dueDay: 15,
    openingBalance: -100,
  });

  it('kesim ve son ödeme tarihleri', () => {
    expect(lastDayBefore(5, '2026-12-08')).toBe('2026-12-05');
    expect(lastDayBefore(5, '2026-12-05')).toBe('2026-11-05');
    expect(lastDayBefore(31, '2026-03-01')).toBe('2026-02-28');
    expect(firstDayAfter(15, '2026-12-05')).toBe('2026-12-15');
    expect(firstDayAfter(3, '2026-12-05')).toBe('2027-01-03');
  });

  it('ekstre: devreden dahil, kesimden sonra ödeme ve yeni harcama ayrı', () => {
    const flows = [
      { date: '2026-11-20', cents: -50000 },
      { date: '2026-12-05', cents: -10000 }, // kesim günü ekstreye girer
      { date: '2026-12-06', cents: 20000 }, // ödeme (transfer)
      { date: '2026-12-07', cents: -3000 },
    ];
    const st = cardStatement(card, flows, '2026-12-08')!;
    expect(st.statementCents).toBe(70000); // 100 + 500 + 100
    expect(st.paidSinceCents).toBe(20000);
    expect(st.remainingCents).toBe(50000);
    expect(st.periodSpendCents).toBe(3000);
    expect(st.dueDate).toBe('2026-12-15');
    // Güncel borç 530; son ödemede 500, sonrakinde 30 (çift sayılmaz).
    expect(cardDueAmountCents(st, 53000, '2026-12-15')).toBe(50000);
    expect(cardDueAmountCents(st, 53000, '2027-01-15')).toBe(3000);
  });

  it('kullanılabilir limit = limit − borç − işlenmemiş taksit', () => {
    const l = cardLimit(card, -200000, 300000);
    expect(l.availableCents).toBe(500000);
    expect(l.usedRatio).toBeCloseTo(0.5);
    expect(cardLimit(card, -900000, 300000).overLimitCents).toBe(200000);
  });

  it('kesim günü yoksa ekstre yok, son ödeme tutarı toplam borç', () => {
    expect(cardStatement(account({ id: 'k', type: 'credit_card' }), [], '2026-12-08')).toBeNull();
    expect(cardDueAmountCents(null, 1234, '2026-12-15')).toBe(1234);
  });
});

describe('borç / alacak', () => {
  const bank = account({ id: 'bank', isDefault: true });
  const lent = debt({ id: 'd1', amount: 1000, accountId: 'bank' });
  const borrowed = debt({ id: 'd2', amount: 500, direction: 'borrowed', accountId: 'bank' });
  const pays = [
    payment({ id: 'p1', debtId: 'd1', amount: 400, date: '2026-11-10', accountId: 'bank' }),
    payment({ id: 'p2', debtId: 'd2', amount: 100, date: '2026-11-15', accountId: 'bank' }),
  ];

  it('hesap bağlantısı bakiyeyi değiştirir, gelir/gider olmadan', () => {
    const flows = debtAccountFlows([lent, borrowed], pays);
    const bal = computeAccountBalances([bank], [], [], flows).get('bank')!;
    // −1000 (verildi) +500 (alındı) +400 (tahsilat) −100 (ödeme)
    expect(bal.balanceCents).toBe(-20000);
  });

  it('kalan ve para birimi başına toplamlar; geçmiş tarihe göre', () => {
    const paid = paidByDebt(pays);
    expect(debtRemainingCents(lent, paid)).toBe(60000);
    expect(debtTotalsByCurrency([lent, borrowed], pays)).toEqual([
      { currency: 'TRY', receivableCents: 60000, payableCents: 40000 },
    ]);
    expect(debtRemainingCents(lent, paidByDebt(pays, '2026-11-01'), '2026-11-01')).toBe(100000);
    expect(debtRemainingCents(lent, paid, '2026-09-30')).toBe(0); // henüz başlamamış
  });
});

describe('net varlık', () => {
  const bank = account({
    id: 'bank',
    isDefault: true,
    openingBalance: 1000,
    createdAt: '2026-12-01T09:00:00Z',
  });
  const cash = account({
    id: 'cash',
    type: 'cash',
    openingBalance: -50,
    createdAt: '2026-12-01T09:00:00Z',
  });
  const card = account({ id: 'card', type: 'credit_card', createdAt: '2026-12-01T09:00:00Z' });
  const usd = account({
    id: 'usd',
    currency: 'USD',
    openingBalance: 10,
    createdAt: '2026-12-01T09:00:00Z',
  });
  const txs = [
    tx({ id: 't0', amount: 200, date: '2026-09-10', kind: 'income', accountId: 'bank' }), // açılıştan eski
    tx({
      id: 'i1',
      amount: 400,
      date: '2026-11-30',
      accountId: 'card',
      installmentPlanId: 'p',
      installmentNo: 1,
    }),
  ];
  const p = plan({
    id: 'p',
    totalAmount: 1200,
    installmentCount: 3,
    generatedCount: 1,
    postedAmount: 400,
  });
  const lent = debt({ id: 'd1', amount: 300, accountId: 'bank', startDate: '2026-11-05' });
  const borrowed = debt({ id: 'd2', amount: 100, direction: 'borrowed', startDate: '2026-11-05' });
  const transfers: Transfer[] = [];

  const input = (): NetWorthInput => {
    const extra = debtAccountFlows([lent, borrowed], []);
    return {
      accounts: [bank, cash, card, usd],
      flows: accountFlowsById([bank, cash, card, usd], txs, transfers, extra),
      plans: [p],
      transactions: txs,
      debts: [lent, borrowed],
      payments: [],
    };
  };

  it('para birimleri ayrı; eksi bakiye yükümlülük; taksit ve bağlı borç çift sayılmaz', () => {
    const lines = computeNetWorth(input());
    const tr = lines.find((l) => l.currency === 'TRY')!;
    // banka: 1000 + 200 − 300 (verilen borç) = 900
    expect(tr.accountAssetsCents).toBe(90000);
    expect(tr.receivableCents).toBe(30000);
    // nakit −50, kart −400 (1. taksit)
    expect(tr.accountDebtCents).toBe(45000);
    expect(tr.installmentCents).toBe(80000);
    expect(tr.payableCents).toBe(10000);
    expect(tr.netCents).toBe(90000 + 30000 - 45000 - 80000 - 10000);
    expect(lines.find((l) => l.currency === 'USD')!.netCents).toBe(1000);
  });

  it('alacak vermek net varlığı değiştirmez (hesap − / alacak +)', () => {
    const base = computeNetWorth({
      ...input(),
      debts: [],
      flows: accountFlowsById([bank, cash, card, usd], txs, transfers),
    });
    const withLent = computeNetWorth(input());
    const diff =
      withLent.find((l) => l.currency === 'TRY')!.netCents -
      base.find((l) => l.currency === 'TRY')!.netCents;
    expect(diff).toBe(-10000); // yalnızca bağlantısız 100'lük borç farkı
  });

  it('geçmiş: açılış tarihi ilk hareketten; henüz alınmamış taksit ve borç yok', () => {
    const oct = computeNetWorth(input(), '2026-10-31').find((l) => l.currency === 'TRY')!;
    // Banka 2026-09-10'da açılmış sayılır: 1000 + 200; nakit (açılış 12-01) dahil değil.
    expect(oct.accountAssetsCents).toBe(120000);
    expect(oct.accountDebtCents).toBe(0);
    expect(oct.installmentCents).toBe(0);
    expect(oct.receivableCents + oct.payableCents).toBe(0);
    const hist = netWorthHistory(input(), 'TRY', 3, new Date(2026, 11, 8));
    expect(hist.map((h) => h.date)).toEqual(['2026-10-31', '2026-11-30', '2026-12-08']);
    expect(hist[0].netCents).toBe(120000);
  });
});

describe('planlama entegrasyonu', () => {
  it('gelecek taksit ve borç vadesi planlı öğedir; ödenmiş borç görünmez', () => {
    const p = plan({
      id: 'p',
      purchaseDate: '2026-11-30',
      generatedCount: 1,
      postedAmount: 333.34,
    });
    const d = debt({ id: 'd', amount: 100, direction: 'borrowed', dueDate: '2026-12-20' });
    const paidOff = debt({ id: 'z', amount: 50, dueDate: '2026-12-21' });
    const items = plannedItemsBetween({
      rules: [],
      plans: [p],
      debts: [d, paidOff],
      payments: [payment({ id: 'x', debtId: 'z', amount: 50, date: '2026-12-01' })],
      fromISO: '2026-12-08',
      toISO: '2027-01-31',
    });
    expect(items.map((i) => [i.type, i.date, i.amountCents])).toEqual([
      ['debt_due', '2026-12-20', 10000],
      ['installment', '2026-12-30', 33333],
      ['installment', '2027-01-30', 33333],
    ]);
  });

  it('harcanabilir tutara ay içindeki taksit girer (bütçeli kategori)', () => {
    const p = plan({
      id: 'p',
      purchaseDate: '2026-11-30',
      generatedCount: 1,
      postedAmount: 333.34,
      categoryId: 'tech',
    });
    const base: Parameters<typeof computeSafeToSpend>[0] = {
      currency: 'TRY',
      budgets: [
        {
          id: 'b',
          userId: 'u',
          categoryId: 'tech',
          amount: 3000,
          currency: 'TRY',
          periodType: 'monthly',
          createdAt: ts,
          updatedAt: ts,
        },
      ],
      transactions: [],
      rules: [],
      today: new Date(2026, 11, 8),
    };
    const without = computeSafeToSpend(base)!;
    const withPlan = computeSafeToSpend({ ...base, plans: [p] })!;
    expect(withPlan.upcomingCents - without.upcomingCents).toBe(33333);
  });

  it('kart borcu hesaplanırken taksit kalanı karta göre toplanır', () => {
    const m = unpostedByAccount([
      plan({ id: 'a', totalAmount: 100 }),
      plan({ id: 'b', totalAmount: 50, accountId: 'other' }),
      plan({ id: 'c', totalAmount: 70, status: 'completed' }),
    ]);
    expect(m.get('card')).toBe(10000);
    expect(m.get('other')).toBe(5000);
  });
});
