import {
  cardDueDatesBetween,
  computeSafeToSpend,
  monthEndISO,
  percentChange,
  plannedItemsBetween,
  ruleOccurrencesBetween,
  summarize,
  summaryRange,
  upcomingOutflowCents,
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

describe('upcomingOutflowCents / monthEndISO', () => {
  it('ay sonu penceresi günlük payla aynıdır', () => {
    expect(monthEndISO(TODAY)).toBe('2026-12-31');
    expect(monthEndISO(new Date(2027, 1, 3))).toBe('2027-02-28');
  });

  it('tüm gerçek ödemeleri sayar; gelir, alacak ve başka para birimi girmez', () => {
    const items = plannedItemsBetween({
      rules: [
        rule({ currency: 'EUR', categoryId: 'food', dayOfMonth: 25, amount: 40 }), // bütçeli
        rule({ currency: 'EUR', categoryId: 'medicine', dayOfMonth: 15, amount: 250 }), // bütçesiz
        rule({ currency: 'EUR', kind: 'income', dayOfMonth: 28, amount: 3000 }), // gelir
        rule({ currency: 'TRY', categoryId: 'subs', dayOfMonth: 20, amount: 65 }), // başka para
      ],
      accounts: [card({ currency: 'EUR', dueDay: 18 })],
      cardDebtCents: new Map([['card', 12000]]),
      debts: [
        {
          id: 'd1',
          direction: 'borrowed',
          amount: 100,
          currency: 'EUR',
          dueDate: '2026-12-22',
        } as never,
        { id: 'd2', direction: 'lent', amount: 70, currency: 'EUR', dueDate: '2026-12-23' } as never,
      ],
      fromISO: '2026-12-10',
      toISO: monthEndISO(TODAY),
    });
    const all = upcomingOutflowCents(items, 'EUR');
    // 40 + 250 + kart 120 + borç 100
    expect(all).toBe(4000 + 25000 + 12000 + 10000);
    expect(upcomingOutflowCents(items, 'TRY')).toBe(6500);

    // Bütçe hesabındaki kısım tümünün alt kümesidir.
    const safe = computeSafeToSpend({
      currency: 'EUR',
      budgets: [budget('food', 650, 'EUR')],
      transactions: [],
      rules: [
        rule({ currency: 'EUR', categoryId: 'food', dayOfMonth: 25, amount: 40 }),
        rule({ currency: 'EUR', categoryId: 'medicine', dayOfMonth: 15, amount: 250 }),
      ],
      today: TODAY,
    })!;
    expect(safe.upcomingCents).toBe(4000);
    expect(safe.upcomingCents).toBeLessThanOrEqual(all);
  });
});

describe('computeSafeToSpend', () => {
  it('bütçe temelinde yalnızca bütçeli kategoriler sayılır', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('food', 3000), budget('bills', 1000)],
      transactions: [
        tx({ categoryId: 'food', amount: 500.5, date: '2026-12-03' }),
        tx({ categoryId: 'rent', amount: 20000, date: '2026-12-01' }), // bütçesiz → sayılmaz
        tx({ categoryId: 'food', amount: 40, date: '2026-12-10' }), // bugün
        tx({ categoryId: 'food', amount: 999, date: '2026-11-30' }), // geçen ay
        tx({ categoryId: 'food', amount: 77, currency: 'USD', date: '2026-12-04' }), // başka para
      ],
      rules: [rule({ categoryId: 'bills', dayOfMonth: 20, amount: 250 })],
      today: TODAY,
    })!;
    expect(s.basis).toBe('budget');
    expect(s.limitCents).toBe(400000);
    expect(s.spentBeforeTodayCents).toBe(50050);
    expect(s.spentTodayCents).toBe(4000);
    expect(s.upcomingCents).toBe(25000);
    expect(s.daysLeft).toBe(22);
    // (400000 − 50050 − 25000) / 22 = 14770.45 → aşağı yuvarla
    expect(s.dailyAllowanceCents).toBe(14770);
    expect(s.todayLeftCents).toBe(10770);
    expect(s.monthLeftCents).toBe(400000 - 50050 - 25000 - 4000);
    // Bütçesiz kira hesaba girmez ama ayrıca raporlanır (ekranda not olarak).
    expect(s.outsideSpentCents).toBe(2000000);
    expect(s.outsideUpcomingCents).toBe(0);
  });

  it('bütçesiz kategorilerdeki yaklaşan ödemeler ayrı raporlanır (Yaklaşan €0 hatası)', () => {
    const s = computeSafeToSpend({
      currency: 'EUR',
      budgets: [budget('food', 650, 'EUR')],
      transactions: [
        tx({ currency: 'EUR', categoryId: 'medicine', amount: 250, date: '2026-12-03' }),
      ],
      rules: [
        rule({ currency: 'EUR', categoryId: 'medicine', dayOfMonth: 15, amount: 250 }),
        rule({ currency: 'EUR', categoryId: 'subs', dayOfMonth: 20, amount: 15 }),
        rule({ currency: 'EUR', categoryId: 'food', dayOfMonth: 25, amount: 40 }),
        rule({ currency: 'EUR', categoryId: 'subs', dayOfMonth: 5, amount: 9 }), // geçti
        rule({ currency: 'TRY', categoryId: 'subs', dayOfMonth: 20, amount: 65 }), // başka para
      ],
      today: TODAY,
    })!;
    expect(s.basis).toBe('budget');
    expect(s.spentBeforeTodayCents).toBe(0);
    expect(s.upcomingCents).toBe(4000);
    expect(s.outsideSpentCents).toBe(25000);
    expect(s.outsideUpcomingCents).toBe(26500);
    // Günlük pay yalnızca bütçeli kapsamla hesaplanır.
    expect(s.monthLeftCents).toBe(65000 - 4000);
  });

  it('gelir temelinde tüm giderler sayılır, dışarıda kalan yoktur', () => {
    const s = computeSafeToSpend({
      currency: 'EUR',
      budgets: [],
      transactions: [
        tx({ currency: 'EUR', kind: 'income', amount: 1000, date: '2026-12-01' }),
        tx({ currency: 'EUR', categoryId: 'medicine', amount: 250, date: '2026-12-03' }),
      ],
      rules: [rule({ currency: 'EUR', categoryId: 'subs', dayOfMonth: 20, amount: 15 })],
      today: TODAY,
    })!;
    expect(s.basis).toBe('income');
    expect(s.upcomingCents).toBe(1500);
    expect(s.outsideSpentCents).toBe(0);
    expect(s.outsideUpcomingCents).toBe(0);
  });

  it('bütçe yoksa bu ayın gelirine göre, tüm giderlerle', () => {
    const s = computeSafeToSpend({
      currency: 'EUR',
      budgets: [budget('food', 3000, 'TRY')],
      transactions: [
        tx({ currency: 'EUR', kind: 'income', amount: 2200, date: '2026-12-01' }),
        tx({ currency: 'EUR', categoryId: 'rent', amount: 900, date: '2026-12-02' }),
      ],
      rules: [rule({ currency: 'EUR', dayOfMonth: 25, amount: 100 })],
      today: TODAY,
    })!;
    expect(s.basis).toBe('income');
    expect(s.limitCents).toBe(220000);
    expect(s.upcomingCents).toBe(10000);
    expect(s.dailyAllowanceCents).toBe(Math.floor((220000 - 90000 - 10000) / 22));
  });

  it('aşımda günlük pay sıfırdır, ay kalanı negatiftir', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('food', 100)],
      transactions: [tx({ categoryId: 'food', amount: 150, date: '2026-12-02' })],
      rules: [],
      today: TODAY,
    })!;
    expect(s.dailyAllowanceCents).toBe(0);
    expect(s.monthLeftCents).toBe(-5000);
  });

  it('bütçe de gelir de yoksa null', () => {
    expect(
      computeSafeToSpend({
        currency: 'USD',
        budgets: [],
        transactions: [],
        rules: [],
        today: TODAY,
      })
    ).toBeNull();
  });

  it('ayın son günü kalan gün 1', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('food', 310)],
      transactions: [],
      rules: [],
      today: new Date(2026, 11, 31),
    })!;
    expect(s.daysLeft).toBe(1);
    expect(s.dailyAllowanceCents).toBe(31000);
  });
});

describe('kategori bazında bugünkü pay', () => {
  it('her bütçe kendi payını alır; toplam paylar toplamıdır', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('food', 2200), budget('fun', 1100)],
      transactions: [tx({ categoryId: 'food', amount: 220, date: '2026-12-02' })],
      rules: [],
      today: TODAY,
    })!;
    const food = s.byCategory.find((c) => c.categoryId === 'food')!;
    const fun = s.byCategory.find((c) => c.categoryId === 'fun')!;
    // food: (220000 − 22000) / 22 = 9000; fun: 110000 / 22 = 5000
    expect(food.dailyAllowanceCents).toBe(9000);
    expect(fun.dailyAllowanceCents).toBe(5000);
    expect(s.dailyAllowanceCents).toBe(14000);
    expect(s.todayLeftCents).toBe(14000);
    expect(s.overTodayCents).toBe(0);
  });

  it('bir kategoride bugünkü payı aşmak diğerinin payını düşürmez', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('food', 2200), budget('fun', 1100)],
      transactions: [tx({ categoryId: 'food', amount: 150, date: '2026-12-10' })], // bugün, pay 100
      rules: [],
      today: TODAY,
    })!;
    const food = s.byCategory.find((c) => c.categoryId === 'food')!;
    expect(food.todayLeftCents).toBe(10000 - 15000);
    expect(s.todayLeftCents).toBe(5000); // yalnız fun'ın payı
    expect(s.overTodayCents).toBe(5000);
  });

  it('bu ayın ileri tarihli gideri yaklaşan sayılır (kart ile günlük pay tutarlı)', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('transport', 2300)],
      transactions: [
        tx({ categoryId: 'transport', amount: 100, date: '2026-12-11' }), // yarın, elle girilmiş
        tx({ categoryId: 'transport', amount: 999, date: '2027-01-02' }), // gelecek ay → sayılmaz
        tx({ categoryId: 'rent', amount: 50, date: '2026-12-20' }), // bütçesiz → dışarıda
      ],
      rules: [],
      today: TODAY,
    })!;
    const c = s.byCategory[0];
    expect(c.upcomingCents).toBe(10000);
    expect(c.spentBeforeTodayCents).toBe(0);
    // (230000 − 10000) / 22 = 10000
    expect(c.dailyAllowanceCents).toBe(10000);
    expect(s.outsideUpcomingCents).toBe(5000);
    expect(s.scheduledTxCents).toBe(15000);
  });

  it('tekrarlayan kurala bağlı ileri tarihli işlem iki kez sayılmaz', () => {
    const s = computeSafeToSpend({
      currency: 'TRY',
      budgets: [budget('bills', 1000)],
      transactions: [
        { ...tx({ categoryId: 'bills', amount: 250, date: '2026-12-20' }), recurringRuleId: 'r1' },
      ],
      rules: [{ ...rule({ categoryId: 'bills', dayOfMonth: 20, amount: 250 }), id: 'r1' }],
      today: TODAY,
    })!;
    expect(s.upcomingCents).toBe(25000);
  });

  it('gelir temelinde kategori kırılımı yoktur', () => {
    const s = computeSafeToSpend({
      currency: 'EUR',
      budgets: [],
      transactions: [tx({ currency: 'EUR', kind: 'income', amount: 2200, date: '2026-12-01' })],
      rules: [],
      today: TODAY,
    })!;
    expect(s.byCategory).toEqual([]);
    expect(s.overTodayCents).toBe(0);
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
