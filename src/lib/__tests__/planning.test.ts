import {
  cardDueDatesBetween,
  computeCategoryDaily,
  computeSpendable,
  monthEndISO,
  percentChange,
  plannedItemsBetween,
  ruleOccurrencesBetween,
  summarize,
  summaryRange,
} from '@/lib/planning';
import { DEFAULT_PLANNING_PREFS, paymentReminderPlan } from '@/lib/planningNotifications';
import type { Account, Transfer } from '@/types/account';
import type { CategoryBudget, Currency, RecurringRule, Transaction } from '@/types';

const NOW = '2026-12-01T00:00:00Z';
// 10 Aralık 2026, Perşembe. Ay 31 gün → bugün dahil 22 gün kaldı.
const TODAY = new Date(2026, 11, 10, 9, 0, 0);

let seq = 0;
function tx(over: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `tx_${seq}`,
    userId: 'u1',
    categoryId: 'food',
    amount: 0,
    currency: 'TRY' as Currency,
    kind: 'expense',
    date: '2026-12-05',
    note: null,
    recurringRuleId: null,
    accountId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

function rule(over: Partial<RecurringRule>): RecurringRule {
  seq += 1;
  return {
    id: `rule_${seq}`,
    userId: 'u1',
    categoryId: 'bills',
    amount: 100,
    currency: 'TRY',
    kind: 'expense',
    note: null,
    frequency: 'monthly',
    dayOfWeek: null,
    dayOfMonth: 20,
    monthOfYear: null,
    startDate: '2026-01-01',
    endDate: null,
    lastGeneratedDate: null,
    active: true,
    isSubscription: false,
    serviceName: null,
    planName: null,
    iconKey: null,
    accountId: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

function budget(categoryId: string, amount: number, currency: Currency = 'TRY'): CategoryBudget {
  return {
    id: `b_${categoryId}_${currency}`,
    userId: 'u1',
    categoryId,
    amount,
    currency,
    periodType: 'monthly',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function card(over: Partial<Account> = {}): Account {
  return {
    id: 'card',
    userId: 'u1',
    name: 'Kart',
    type: 'credit_card',
    currency: 'TRY',
    openingBalance: 0,
    iconKey: null,
    creditLimit: 10000,
    statementDay: 1,
    dueDay: 31,
    isDefault: false,
    sortOrder: 0,
    archivedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

describe('ruleOccurrencesBetween', () => {
  it('başlangıç hariç, bitiş dahil; pasif kural boş', () => {
    expect(
      ruleOccurrencesBetween(
        rule({ frequency: 'weekly', dayOfWeek: 1 }),
        '2026-12-07',
        '2026-12-21'
      )
    ).toEqual(['2026-12-14', '2026-12-21']);
    expect(ruleOccurrencesBetween(rule({ active: false }), '2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('bitiş tarihini aşmaz', () => {
    const r = rule({ frequency: 'daily', endDate: '2026-12-12' });
    expect(ruleOccurrencesBetween(r, '2026-12-10', '2026-12-31')).toEqual([
      '2026-12-11',
      '2026-12-12',
    ]);
  });
});

describe('cardDueDatesBetween', () => {
  it('kısa ayda ayın son gününe sığar, arşivli kart yok sayılır', () => {
    expect(cardDueDatesBetween(card(), '2027-01-31', '2027-03-31')).toEqual([
      '2027-02-28',
      '2027-03-31',
    ]);
    expect(cardDueDatesBetween(card({ archivedAt: NOW }), '2026-12-01', '2026-12-31')).toEqual([]);
    expect(cardDueDatesBetween(card({ type: 'bank' }), '2026-12-01', '2026-12-31')).toEqual([]);
  });
});

describe('plannedItemsBetween', () => {
  it('kuralları ve kart ödemesini tarihe göre sıralar; kart tutarı borçtur', () => {
    const items = plannedItemsBetween({
      rules: [rule({ dayOfMonth: 20, amount: 49.9 })],
      accounts: [card({ dueDay: 15 })],
      cardDebtCents: new Map([['card', 123450]]),
      fromISO: '2026-12-10',
      toISO: '2026-12-31',
    });
    expect(items.map((i) => [i.type, i.date, i.amountCents])).toEqual([
      ['card_due', '2026-12-15', 123450],
      ['rule', '2026-12-20', 4990],
    ]);
  });
});

describe('monthEndISO', () => {
  it('ay sonu penceresi günlük payla aynıdır', () => {
    expect(monthEndISO(TODAY)).toBe('2026-12-31');
    expect(monthEndISO(new Date(2027, 1, 3))).toBe('2027-02-28');
  });
});

describe('computeSpendable (elindeki paraya göre)', () => {
  const account = (over: Partial<Account>) => card({ type: 'bank', creditLimit: null, dueDay: null, ...over });
  type Flows = Map<string, { date: string; cents: number }[]>;
  const base = (over: Partial<Parameters<typeof computeSpendable>[0]> = {}) =>
    computeSpendable({
      currency: 'TRY',
      accounts: [account({ id: 'bank', openingBalance: 2200 })],
      flows: new Map(),
      transactions: [],
      rules: [],
      today: TODAY,
      ...over,
    });

  it('nakit + banka, kalan güne bölünür; bütçe gerekmez', () => {
    const s = base({
      accounts: [
        account({ id: 'bank', openingBalance: 2000 }),
        account({ id: 'cash', type: 'cash', openingBalance: 200 }),
      ],
    })!;
    expect(s.cashCents).toBe(220000);
    expect(s.daysLeft).toBe(22);
    expect(s.todayLeftCents).toBe(10000);
  });

  it('birikim, arşivli ve başka para birimindeki hesaplar sayılmaz', () => {
    const s = base({
      accounts: [
        account({ id: 'bank', openingBalance: 2200 }),
        account({ id: 'sav', type: 'savings', openingBalance: 50000 }),
        account({ id: 'old', archivedAt: NOW, openingBalance: 50000 }),
        account({ id: 'usd', currency: 'USD', openingBalance: 50000 }),
      ],
    })!;
    expect(s.cashCents).toBe(220000);
  });

  it('kart borcu ve ay sonuna kadarki ödemeler düşülür; kart son ödemesi iki kez sayılmaz', () => {
    const s = base({
      accounts: [
        account({ id: 'bank', openingBalance: 5000 }),
        card({ id: 'card', openingBalance: -1000, dueDay: 20 }),
      ],
      rules: [
        rule({ dayOfMonth: 20, amount: 300 }),
        rule({ dayOfMonth: 5, amount: 999 }), // bu ay geçti
        rule({ kind: 'income', dayOfMonth: 15, amount: 9000 }), // gelmemiş gelir sayılmaz
        rule({ currency: 'USD', dayOfMonth: 20, amount: 70 }),
      ],
      debts: [
        { id: 'd1', direction: 'borrowed', amount: 400, currency: 'TRY', dueDate: '2026-12-22' },
        { id: 'd2', direction: 'borrowed', amount: 100, currency: 'TRY', dueDate: '2026-12-01' }, // gecikmiş
        { id: 'd3', direction: 'borrowed', amount: 900, currency: 'TRY', dueDate: '2027-01-05' },
        { id: 'd4', direction: 'lent', amount: 900, currency: 'TRY', dueDate: '2026-12-20' },
      ] as never,
    })!;
    expect(s.cardDebtCents).toBe(100000);
    expect(s.upcomingCents).toBe(30000 + 40000 + 10000);
    expect(s.monthLeftCents).toBe(500000 - 100000 - 80000);
    expect(s.dailyAllowanceCents).toBe(Math.floor(320000 / 22));
  });

  it('bugünkü harcama o günün payından düşer, pay gün içinde değişmez', () => {
    const flows: Flows = new Map([['bank', [{ date: '2026-12-10', cents: -4000 }]]]);
    const s = base({ flows, transactions: [tx({ amount: 40, date: '2026-12-10', accountId: 'bank' })] })!;
    expect(s.cashCents).toBe(216000);
    expect(s.dailyAllowanceCents).toBe(10000);
    expect(s.todayLeftCents).toBe(6000);
  });

  it('kartla bugünkü harcama da paydan düşer', () => {
    const s = base({
      accounts: [account({ id: 'bank', openingBalance: 2200 }), card({ id: 'card' })],
      flows: new Map([['card', [{ date: '2026-12-10', cents: -15000 }]]]) as Flows,
      transactions: [tx({ amount: 150, date: '2026-12-10', accountId: 'card' })],
    })!;
    expect(s.dailyAllowanceCents).toBe(10000);
    expect(s.todayLeftCents).toBe(-5000);
  });

  it('ileri tarihli gider bir kez, yaklaşan olarak sayılır; birikimden ödenen sayılmaz', () => {
    const s = base({
      accounts: [
        account({ id: 'bank', openingBalance: 2200 }),
        account({ id: 'sav', type: 'savings', openingBalance: 900 }),
      ],
      flows: new Map([['bank', [{ date: '2026-12-11', cents: -11000 }]]]) as Flows,
      transactions: [
        tx({ amount: 110, date: '2026-12-11', accountId: 'bank' }),
        tx({ amount: 50, date: '2026-12-12', accountId: 'sav' }),
        tx({ amount: 999, date: '2027-01-02', accountId: 'bank' }),
        tx({ amount: 250, date: '2026-12-20', recurringRuleId: 'r1' }),
      ],
      rules: [rule({ id: 'r1', dayOfMonth: 20, amount: 250 }), rule({ accountId: 'sav', dayOfMonth: 21, amount: 500 })],
    })!;
    expect(s.cashCents).toBe(220000);
    expect(s.upcomingCents).toBe(11000 + 25000);
  });

  it('ödemeler parayı aşarsa pay 0, ay sonu eksi', () => {
    const s = base({ rules: [rule({ dayOfMonth: 20, amount: 3000 })] })!;
    expect(s.dailyAllowanceCents).toBe(0);
    expect(s.todayLeftCents).toBe(0);
    expect(s.monthLeftCents).toBe(-80000);
  });

  it('hesaplarda para görünmüyorsa null; parasını bugün bitiren kişide null değil', () => {
    expect(base({ accounts: [] })).toBeNull();
    expect(base({ accounts: [account({ id: 'bank', openingBalance: -150 })] })).toBeNull();
    const s = base({
      accounts: [account({ id: 'bank', openingBalance: 100 })],
      flows: new Map([['bank', [{ date: '2026-12-10', cents: -10000 }]]]) as Flows,
      transactions: [tx({ amount: 100, date: '2026-12-10', accountId: 'bank' })],
    })!;
    expect(s.cashCents).toBe(0);
    expect(s.todayLeftCents).toBeLessThan(0);
  });

  it('ayın son günü kalan gün 1', () => {
    const s = base({ today: new Date(2026, 11, 31) })!;
    expect(s.daysLeft).toBe(1);
    expect(s.dailyAllowanceCents).toBe(220000);
  });
});

describe('computeCategoryDaily (bütçe kartındaki "Bugün")', () => {
  const daily = (over: Partial<Parameters<typeof computeCategoryDaily>[0]>) =>
    computeCategoryDaily({ budgets: [], transactions: [], rules: [], today: TODAY, ...over });

  it('her bütçe kendi payını alır; bir kategorideki aşım diğerini etkilemez', () => {
    const [food, fun] = daily({
      budgets: [budget('food', 2200), budget('fun', 1100)],
      transactions: [
        tx({ categoryId: 'food', amount: 150, date: '2026-12-10' }),
        tx({ categoryId: 'food', amount: 77, currency: 'USD', date: '2026-12-04' }), // başka para
        tx({ categoryId: 'food', amount: 999, date: '2026-11-30' }), // geçen ay
      ],
    });
    expect(food.todayLeftCents).toBe(10000 - 15000);
    expect(fun.todayLeftCents).toBe(5000);
  });

  it('önceki harcama ve planlı ödeme düşülür, aşağı yuvarlanır', () => {
    const [bills] = daily({
      budgets: [budget('bills', 1000)],
      transactions: [tx({ categoryId: 'bills', amount: 100.5, date: '2026-12-03' })],
      rules: [rule({ categoryId: 'bills', dayOfMonth: 20, amount: 250 })],
    });
    expect(bills.dailyAllowanceCents).toBe(Math.floor((100000 - 10050 - 25000) / 22));
  });

  it('ileri tarihli gider yaklaşan sayılır; kurala bağlı olan iki kez sayılmaz', () => {
    const [transport, bills] = daily({
      budgets: [budget('transport', 2300), budget('bills', 1000)],
      transactions: [
        tx({ categoryId: 'transport', amount: 100, date: '2026-12-11' }),
        tx({ categoryId: 'transport', amount: 999, date: '2027-01-02' }),
        tx({ categoryId: 'bills', amount: 250, date: '2026-12-20', recurringRuleId: 'r1' }),
      ],
      rules: [rule({ id: 'r1', categoryId: 'bills', dayOfMonth: 20, amount: 250 })],
    });
    expect(transport.dailyAllowanceCents).toBe(10000);
    expect(bills.upcomingCents).toBe(25000);
  });

  it('bütçe aşıldığında pay 0, ay kalanı eksi', () => {
    const [food] = daily({
      budgets: [budget('food', 100)],
      transactions: [tx({ categoryId: 'food', amount: 150, date: '2026-12-02' })],
    });
    expect(food.dailyAllowanceCents).toBe(0);
    expect(food.monthLeftCents).toBe(-5000);
  });
});

describe('summaryRange', () => {
  it('hafta pazartesi başlar; önceki hafta/ay', () => {
    expect(summaryRange('week', 0, TODAY)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(summaryRange('week', -1, TODAY)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(summaryRange('week', 0, new Date(2026, 11, 13))).toEqual({
      from: '2026-12-07',
      to: '2026-12-13',
    });
    expect(summaryRange('month', -1, TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(summaryRange('month', 1, TODAY)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
  });
});

describe('summarize', () => {
  const main = { ...card({ id: 'main', type: 'bank', dueDay: null, isDefault: true }) };
  it('para birimlerini ayırır, transferleri gelir/gider saymaz, kuruş doğru', () => {
    const transfers: Transfer[] = [
      {
        id: 'tr1',
        userId: 'u1',
        fromAccountId: 'main',
        toAccountId: 'card',
        fromAmount: 500,
        toAmount: 500,
        date: '2026-12-08',
        note: null,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];
    const out = summarize({
      transactions: [
        tx({ kind: 'income', amount: 1000.1, date: '2026-12-07', categoryId: 'salary' }),
        tx({ amount: 0.1, date: '2026-12-08', categoryId: 'food' }),
        tx({ amount: 0.2, date: '2026-12-09', categoryId: 'food', accountId: 'card' }),
        tx({ amount: 300, date: '2026-12-09', categoryId: 'bills' }),
        tx({ amount: 50, currency: 'USD', date: '2026-12-09' }),
        tx({ amount: 999, date: '2026-12-14' }), // aralık dışı
      ],
      transfers,
      accounts: [main, card()],
      from: '2026-12-07',
      to: '2026-12-13',
    });
    const tr = out.find((s) => s.currency === 'TRY')!;
    expect(tr.incomeCents).toBe(100010);
    expect(tr.expenseCents).toBe(30030);
    expect(tr.netCents).toBe(69980);
    expect(tr.transferCount).toBe(1);
    expect(tr.topCategories).toEqual([
      { categoryId: 'bills', cents: 30000 },
      { categoryId: 'food', cents: 30 },
    ]);
    expect(tr.byAccount.find((a) => a.accountId === 'card')?.expenseCents).toBe(20);
    expect(tr.byAccount.find((a) => a.accountId === 'main')?.incomeCents).toBe(100010);
    expect(out.find((s) => s.currency === 'USD')?.expenseCents).toBe(5000);
  });
});

describe('percentChange', () => {
  it('önceki sıfırsa null', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(10, 0)).toBeNull();
  });
});

describe('paymentReminderPlan', () => {
  const base = {
    accounts: [card({ dueDay: 15 })],
    cardDebtCents: new Map([['card', 5000]]),
    now: TODAY,
  };

  it('tercih kapalıyken hiçbir şey zamanlamaz', () => {
    expect(
      paymentReminderPlan({ ...base, prefs: DEFAULT_PLANNING_PREFS, rules: [rule({})] })
    ).toEqual([]);
  });

  it('abonelikleri atlar (kendi modülünde), 1 gün önce 09:00, geçmişi atlar', () => {
    const plan = paymentReminderPlan({
      ...base,
      now: new Date(2026, 11, 10, 8, 0, 0),
      prefs: { payments: true, cardDue: true, summaries: false },
      rules: [
        rule({ id: 'bill', dayOfMonth: 11, amount: 450 }),
        rule({ id: 'sub', isSubscription: true, serviceName: 'X', dayOfMonth: 12 }),
        rule({ id: 'inc', kind: 'income', dayOfMonth: 12 }),
      ],
    });
    const first = plan
      .slice(0, 2)
      .map((p) => [p.item.type, p.item.date, p.fireAt.getDate(), p.fireAt.getHours()]);
    expect(first).toEqual([
      ['rule', '2026-12-11', 10, 9],
      ['card_due', '2026-12-15', 14, 9],
    ]);
    expect(plan.some((p) => p.item.type === 'rule' && p.item.rule.id === 'sub')).toBe(false);
  });

  it('en fazla 20 hatırlatma (iOS 64 sınırı)', () => {
    const plan = paymentReminderPlan({
      ...base,
      prefs: { payments: true, cardDue: false, summaries: false },
      rules: [rule({ frequency: 'daily' })],
    });
    expect(plan).toHaveLength(20);
  });
});
