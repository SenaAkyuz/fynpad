import {
  avgDailySpend,
  cashFlowSeries,
  compareMonthlySavings,
  computeMonthlyGoalContributions,
  computeMonthlyNetSavings,
  computeMonthlySavingsRequired,
  topCategories,
} from '@/lib/analytics';
import { computeBudgetStatus } from '@/lib/budgets';
import { fromISODate, toISODate } from '@/lib/format';
import { computeGoalProgress } from '@/lib/goals';
import {
  getNextPeriod,
  getPeriodRange,
  getPreviousPeriod,
  getTodayPeriod,
  isCurrentPeriod,
  makeCustomPeriod,
  periodDayCount,
} from '@/lib/period';
import { countOccurrencesUpTo, nextOccurrenceDate } from '@/lib/recurring';
import { nextRenewalDate, upcomingRenewalDates } from '@/lib/subscriptions';
import { filterTransactionsByRange } from '@/lib/transactionCache';
import { getBreakdown, getTotals } from '@/lib/transactions';
import type { CategoryBudget, Goal, Subscription, Transaction } from '@/types';

/**
 * Tarih akışı + hesaplama regresyon testleri: dönem sınırları (ay sonu, şubat/artık yıl,
 * yıl devri), UTC+3 gece yarısı, ortalama günlük harcama, bütçe ayı, hedef aylık birikim,
 * tekrarlayan/abonelik sonraki tarih ve DST'de bildirim tarihleri.
 */

let seq = 0;
function tx(over: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `tx_${seq}`,
    userId: 'u1',
    categoryId: 'cat_a',
    amount: 100,
    currency: 'TRY',
    kind: 'expense',
    date: '2026-07-10',
    note: null,
    recurringRuleId: null,
    accountId: null,
    createdAt: '2026-07-10T00:00:00Z',
    updatedAt: '2026-07-10T00:00:00Z',
    ...over,
  };
}

function goal(over: Partial<Goal>): Goal {
  return {
    id: 'g1',
    userId: 'u1',
    name: 'Tatil',
    description: null,
    targetAmount: 12000,
    currentAmount: 0,
    currency: 'TRY',
    targetDate: null,
    iconKey: null,
    completedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...over,
  };
}

function sub(over: Partial<Subscription>): Subscription {
  return {
    id: 's1',
    userId: 'u1',
    categoryId: 'cat_sub',
    amount: 100,
    currency: 'TRY',
    kind: 'expense',
    note: null,
    frequency: 'monthly',
    dayOfWeek: null,
    dayOfMonth: 1,
    monthOfYear: null,
    startDate: '2026-01-01',
    endDate: null,
    lastGeneratedDate: null,
    active: true,
    isSubscription: true,
    serviceName: 'Netflix',
    planName: null,
    iconKey: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...over,
  } as Subscription;
}

// ──────────────────────────────────────────────
// Dönem filtresi
// ──────────────────────────────────────────────

describe('period — sınırlar ve gezinme', () => {
  it('ay: şubat artık yılda 29, normal yılda 28 gün', () => {
    expect(getPeriodRange({ type: 'month', anchorDate: '2028-02-01' })).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
    expect(getPeriodRange({ type: 'month', anchorDate: '2026-02-15' })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(periodDayCount({ type: 'month', anchorDate: '2028-02-01' })).toBe(29);
  });

  it('ay: 31 Ocak anchor → önceki/sonraki ay taşmaz (Marta atlamaz)', () => {
    const jan31 = { type: 'month' as const, anchorDate: '2026-01-31' };
    expect(getNextPeriod(jan31)).toEqual({ type: 'month', anchorDate: '2026-02-01' });
    expect(getPreviousPeriod({ type: 'month', anchorDate: '2026-03-31' })).toEqual({
      type: 'month',
      anchorDate: '2026-02-01',
    });
  });

  it('ay/gün/yıl: yıl devri', () => {
    expect(getNextPeriod({ type: 'month', anchorDate: '2026-12-01' })).toEqual({
      type: 'month',
      anchorDate: '2027-01-01',
    });
    expect(getPreviousPeriod({ type: 'month', anchorDate: '2026-01-01' })).toEqual({
      type: 'month',
      anchorDate: '2025-12-01',
    });
    expect(getNextPeriod({ type: 'day', anchorDate: '2026-12-31' })).toEqual({
      type: 'day',
      anchorDate: '2027-01-01',
    });
    expect(getPreviousPeriod({ type: 'day', anchorDate: '2028-03-01' })).toEqual({
      type: 'day',
      anchorDate: '2028-02-29',
    });
    expect(getPeriodRange({ type: 'year', anchorDate: '2026-01-01' })).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(periodDayCount({ type: 'year', anchorDate: '2028-01-01' })).toBe(366);
  });

  it('custom: ters aralık normalize, önceki/sonraki aynı uzunlukta bitişik pencere', () => {
    const c = makeCustomPeriod('2026-03-10', '2026-03-01');
    expect(c).toEqual({ type: 'custom', start: '2026-03-01', end: '2026-03-10' });
    expect(getPreviousPeriod(c)).toEqual({ type: 'custom', start: '2026-02-19', end: '2026-02-28' });
    expect(getNextPeriod(c)).toEqual({ type: 'custom', start: '2026-03-11', end: '2026-03-20' });
    expect(periodDayCount(c)).toBe(10);
  });

  it('gün sayımı DST geçişinden etkilenmez (Europe/Berlin, 25 Ekim 2026)', () => {
    const prev = process.env.TZ;
    process.env.TZ = 'Europe/Berlin';
    try {
      expect(periodDayCount({ type: 'month', anchorDate: '2026-10-01' })).toBe(31);
      expect(periodDayCount({ type: 'month', anchorDate: '2026-03-01' })).toBe(31);
      expect(getNextPeriod({ type: 'day', anchorDate: '2026-10-25' })).toEqual({
        type: 'day',
        anchorDate: '2026-10-26',
      });
    } finally {
      process.env.TZ = prev;
    }
  });

  it('bugünün dönemi + isCurrentPeriod', () => {
    const today = new Date(2026, 6, 20, 0, 30); // 20 Temmuz 00:30 yerel
    expect(getTodayPeriod('month', today)).toEqual({ type: 'month', anchorDate: '2026-07-01' });
    expect(getTodayPeriod('day', today)).toEqual({ type: 'day', anchorDate: '2026-07-20' });
    expect(isCurrentPeriod({ type: 'month', anchorDate: '2026-07-01' }, today)).toBe(true);
    expect(isCurrentPeriod({ type: 'month', anchorDate: '2025-07-01' }, today)).toBe(false);
    expect(isCurrentPeriod({ type: 'day', anchorDate: '2026-07-20' }, today)).toBe(true);
  });

  it('dönem filtresi kapsayıcı: ayın ilk ve son günü dahil, komşu aylar hariç', () => {
    const range = getPeriodRange({ type: 'month', anchorDate: '2026-02-01' });
    const list = [
      tx({ date: '2026-01-31' }),
      tx({ date: '2026-02-01' }),
      tx({ date: '2026-02-28' }),
      tx({ date: '2026-03-01' }),
    ];
    expect(filterTransactionsByRange(list, range).map((t) => t.date)).toEqual([
      '2026-02-01',
      '2026-02-28',
    ]);
  });
});

describe('UTC+3 (Europe/Istanbul) gece yarısı', () => {
  it('00:30 yerel saatte oluşturulan işlem aynı yerel güne/aya yazılır', () => {
    const prev = process.env.TZ;
    process.env.TZ = 'Europe/Istanbul';
    try {
      // 1 Ağustos 00:30 TRT = 31 Temmuz 21:30 UTC. toISOString() olsaydı 31 Temmuz olurdu.
      const d = new Date(2026, 7, 1, 0, 30);
      expect(d.toISOString().slice(0, 10)).toBe('2026-07-31');
      expect(toISODate(d)).toBe('2026-08-01');
      expect(getTodayPeriod('month', d)).toEqual({ type: 'month', anchorDate: '2026-08-01' });
      // fromISODate yerel gece yarısı → gün kaymaz.
      expect(fromISODate('2026-08-01').getDate()).toBe(1);
    } finally {
      process.env.TZ = prev;
    }
  });
});

// ──────────────────────────────────────────────
// Toplamlar
// ──────────────────────────────────────────────

describe('toplamlar', () => {
  it('getTotals: yalnızca seçili para birimi; net = gelir − gider', () => {
    const totals = getTotals(
      [
        tx({ kind: 'income', amount: 1000 }),
        tx({ kind: 'expense', amount: 250 }),
        tx({ kind: 'expense', amount: 75, currency: 'USD' }),
      ],
      'TRY'
    );
    expect(totals).toMatchObject({ income: 1000, expense: 250, net: 750 });
  });

  it('getBreakdown: yüzdeler ~100 toplar (6+ kategori "Diğer" ile)', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((c, i) =>
      tx({ categoryId: c, amount: (i + 1) * 13.37 })
    );
    const { segments, total } = getBreakdown(list, [], 'TRY');
    const sum = segments.reduce((s, x) => s + x.percent, 0);
    expect(sum).toBeCloseTo(100, 6);
    expect(segments.reduce((s, x) => s + x.total, 0)).toBeCloseTo(total, 6);
    expect(segments).toHaveLength(6);
  });

  it('getBreakdown / topCategories: gider yoksa yüzde NaN olmaz', () => {
    expect(getBreakdown([tx({ kind: 'income' })], [], 'TRY')).toEqual({ segments: [], total: 0 });
    expect(topCategories([], 'TRY')).toEqual([]);
  });

  it('cashFlowSeries: ay bucket sayısı = ayın gün sayısı, ay dışı işlem dahil edilmez', () => {
    const { buckets } = cashFlowSeries(
      [tx({ date: '2028-02-29', amount: 40 }), tx({ date: '2028-03-01', amount: 999 })],
      { type: 'month', anchorDate: '2028-02-01' },
      'TRY'
    );
    expect(buckets).toHaveLength(29);
    expect(buckets[28]).toMatchObject({ date: '2028-02-29', expense: 40 });
    expect(buckets.reduce((s, b) => s + b.expense, 0)).toBe(40);
  });

  it('cashFlowSeries: yıl → 12 aylık bucket', () => {
    const { buckets } = cashFlowSeries(
      [tx({ date: '2026-12-31', amount: 10 })],
      { type: 'year', anchorDate: '2026-01-01' },
      'TRY'
    );
    expect(buckets).toHaveLength(12);
    expect(buckets[11]).toMatchObject({ date: '2026-12', expense: 10 });
  });
});

describe('avgDailySpend — devam eden dönemde geçen gün sayısına böler', () => {
  const july = { type: 'month' as const, anchorDate: '2026-07-01' };
  const list = [tx({ date: '2026-07-01', amount: 300 }), tx({ date: '2026-07-05', amount: 400 })];

  it('içinde bulunulan ay: 10 Temmuz → 700 / 10 gün', () => {
    expect(avgDailySpend(list, july, 'TRY', 'all', new Date(2026, 6, 10, 15))).toBeCloseTo(70);
  });

  it('geçmiş ay: tam ay (31 gün)', () => {
    expect(avgDailySpend(list, july, 'TRY', 'all', new Date(2026, 8, 3))).toBeCloseTo(700 / 31);
  });

  it('ayın ilk günü: 1 güne böler (sıfıra bölme yok)', () => {
    expect(avgDailySpend(list.slice(0, 1), july, 'TRY', 'all', new Date(2026, 6, 1, 0, 5))).toBe(300);
  });

  it('gelecek dönem: tam dönem gün sayısı (NaN/Infinity yok)', () => {
    expect(avgDailySpend([], july, 'TRY', 'all', new Date(2026, 5, 1))).toBe(0);
  });

  it('para birimi dışı gider dahil edilmez', () => {
    expect(
      avgDailySpend(
        [tx({ amount: 100 }), tx({ amount: 9999, currency: 'EUR' })],
        { type: 'day', anchorDate: '2026-07-10' },
        'TRY',
        'all',
        new Date(2026, 6, 10, 12)
      )
    ).toBe(100);
  });
});

describe('computeMonthlyNetSavings — yalnızca içinde bulunulan takvim ayı', () => {
  it('gelecek ay tarihli işlemler bu ayın birikimine eklenmez', () => {
    const today = new Date(2026, 6, 20);
    const { byCurrency } = computeMonthlyNetSavings(
      [
        tx({ kind: 'income', amount: 5000, date: '2026-07-01' }),
        tx({ kind: 'expense', amount: 1000, date: '2026-07-31' }),
        tx({ kind: 'income', amount: 9999, date: '2026-08-01' }), // gelecek ay
        tx({ kind: 'expense', amount: 500, date: '2026-06-30' }), // geçen ay
      ],
      today
    );
    expect(byCurrency.get('TRY')).toBe(4000);
  });
});

describe('computeMonthlyGoalContributions — gerçek birikim gelir−gider değil, hedef katkısıdır', () => {
  const today = new Date(2026, 6, 20);
  const goals = [
    { id: 'g1', currency: 'TRY' as const },
    { id: 'g2', currency: 'EUR' as const },
  ];
  const c = (goalId: string, amount: number, contributedOn: string, kind = 'manual') => ({
    goalId,
    amount,
    contributedOn,
    kind,
  });

  it('yalnızca bu ayın katkılarını hedefin para birimine göre toplar; initial ve başka ay sayılmaz', () => {
    const { byCurrency } = computeMonthlyGoalContributions(
      [
        c('g1', 1000, '2026-07-01'),
        c('g1', 250.1, '2026-07-31', 'adjustment'),
        c('g1', -200, '2026-07-15'), // çekilen tutar düşülür
        c('g1', 5000, '2026-07-02', 'initial'), // eski bakiye aktarımı
        c('g1', 9999, '2026-08-01'), // gelecek ay
        c('g2', 300, '2026-06-30'), // geçen ay
        c('silinmis', 700, '2026-07-10'), // hedef yok
      ],
      goals,
      today
    );
    expect(byCurrency.get('TRY')).toBe(1050.1);
    expect(byCurrency.has('EUR')).toBe(false);
  });

  it('katkı yoksa gelir olsa bile birikim sıfırdır', () => {
    const { byCurrency } = computeMonthlyGoalContributions([], goals, today);
    expect(byCurrency.size).toBe(0);
  });
});

describe('computeMonthlySavingsRequired — gecikmiş hedefler yok sayılmaz', () => {
  const today = new Date(2026, 6, 20); // 20 Temmuz 2026
  const net = (amount: number) => ({ byCurrency: new Map([['TRY' as const, amount]]) });

  it('hepsi zamanında: yalnızca aylık paylar toplanır', () => {
    const req = computeMonthlySavingsRequired(
      [
        goal({ id: 'a', targetDate: '2026-12-20', targetAmount: 6000 }), // 5 ay → 1200
        goal({ id: 'b', targetDate: '2026-08-20', targetAmount: 1000 }), // 1 ay → 1000
      ],
      today
    );
    expect(req.byCurrency.get('TRY')).toBeCloseTo(2200);
    expect(req.overdueCount).toBe(0);
    expect(compareMonthlySavings(req, net(2500))[0].status).toBe('over');
  });

  it('bir hedef gecikmiş: kalan tutarın tamamı bu ay gereken olarak eklenir', () => {
    const req = computeMonthlySavingsRequired(
      [
        goal({ id: 'a', targetDate: '2026-12-20', targetAmount: 6000 }), // 1200
        goal({ id: 'late', targetDate: '2026-01-31', targetAmount: 10000, currentAmount: 4000 }), // 6000
      ],
      today
    );
    expect(req.byCurrency.get('TRY')).toBeCloseTo(7200);
    expect(req.overdueCount).toBe(1);
    // Eskiden gerekli 1200 sayılır ve 2500 net "Hedefi aştı" derdi.
    expect(compareMonthlySavings(req, net(2500))[0].status).toBe('behind');
  });

  it('hepsi gecikmiş: kart kaybolmaz, gereken = kalanların toplamı', () => {
    const req = computeMonthlySavingsRequired(
      [
        goal({ id: 'x', targetDate: '2026-01-31', targetAmount: 5000, currentAmount: 1000 }),
        goal({ id: 'y', targetDate: '2026-07-20', targetAmount: 3000 }), // son gün bugün → vadesi geldi
      ],
      today
    );
    expect(req.hasAnyDeadline).toBe(true);
    expect(req.byCurrency.get('TRY')).toBeCloseTo(7000);
    expect(req.overdueCount).toBe(2);
    const [cmp] = compareMonthlySavings(req, net(2500));
    expect(cmp.required).toBeCloseTo(7000);
    expect(cmp.status).toBe('behind');
  });

  it('tamamlanmış hedefler (completedAt veya tutar dolu) — gecikmiş olsa da — eklenmez', () => {
    const req = computeMonthlySavingsRequired(
      [
        goal({ id: 'done', targetDate: '2026-01-31', completedAt: '2026-01-15T00:00:00Z' }),
        goal({ id: 'full', targetDate: '2026-02-28', targetAmount: 1000, currentAmount: 1000 }),
        goal({ id: 'full2', targetDate: '2026-12-20', targetAmount: 1000, currentAmount: 1500 }),
      ],
      today
    );
    expect(req.byCurrency.size).toBe(0);
    expect(req.overdueCount).toBe(0);
    expect(compareMonthlySavings(req, net(2500))).toEqual([]);
  });

  it('para birimleri ayrı tutulur; tarihsiz hedef eklenmez', () => {
    const req = computeMonthlySavingsRequired(
      [
        goal({ id: 'eur', currency: 'EUR', targetDate: '2026-03-01', targetAmount: 7500 }),
        goal({ id: 'nodate', targetAmount: 99999 }),
      ],
      today
    );
    expect(req.byCurrency.get('EUR')).toBeCloseTo(7500);
    expect(req.byCurrency.has('TRY')).toBe(false);
  });
});

// ──────────────────────────────────────────────
// Bütçe
// ──────────────────────────────────────────────

describe('computeBudgetStatus — doğru ay', () => {
  const budget: CategoryBudget = {
    id: 'b1',
    userId: 'u1',
    categoryId: 'cat_a',
    amount: 1000,
    currency: 'TRY',
    periodType: 'monthly',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  it('yalnızca asOf ayındaki, aynı kategori + para birimindeki giderler sayılır; aşım hesaplanır', () => {
    const status = computeBudgetStatus(
      budget,
      [
        tx({ date: '2026-02-01', amount: 600 }),
        tx({ date: '2026-02-28', amount: 600 }),
        tx({ date: '2026-01-31', amount: 600 }), // önceki ay
        tx({ date: '2026-03-01', amount: 600 }), // sonraki ay
        tx({ date: '2026-02-10', amount: 600, categoryId: 'cat_b' }),
        tx({ date: '2026-02-10', amount: 600, kind: 'income' }),
        tx({ date: '2026-02-10', amount: 600, currency: 'USD' }),
      ],
      new Date(2026, 1, 15)
    );
    expect(status.spent).toBe(1200);
    expect(status.remaining).toBe(-200);
    expect(status.isOver).toBe(true);
    expect(status.overAmount).toBe(200);
    expect(status.percent).toBeCloseTo(120);
  });
});

// ──────────────────────────────────────────────
// Hedefler
// ──────────────────────────────────────────────

describe('computeGoalProgress', () => {
  const today = new Date(2026, 0, 1, 14, 0); // 1 Ocak 2026 öğleden sonra

  it('gün sayısı saatten bağımsız; geçmiş tarih negatif (overdue)', () => {
    expect(computeGoalProgress(goal({ targetDate: '2026-01-02' }), today).daysUntilDeadline).toBe(1);
    expect(computeGoalProgress(goal({ targetDate: '2026-01-01' }), today).daysUntilDeadline).toBe(0);
    expect(computeGoalProgress(goal({ targetDate: '2025-12-30' }), today).daysUntilDeadline).toBe(-2);
  });

  it('yüzde 100 ile sınırlı, hedef 0 iken NaN yok', () => {
    expect(computeGoalProgress(goal({ currentAmount: 15000 }), today).percent).toBe(100);
    expect(computeGoalProgress(goal({ targetAmount: 0 }), today).percent).toBe(0);
  });

  it('aylık gereken: 1 Oca → 1 Şub (31 gün) = 1 ay → kalan tutarın tamamı', () => {
    const p = computeGoalProgress(goal({ targetDate: '2026-02-01', targetAmount: 1000 }), today);
    expect(p.monthlyNeeded).toBeCloseTo(1000);
  });

  it('aylık gereken: 1 Oca → 31 Ara = 12 ay (13 değil)', () => {
    const p = computeGoalProgress(goal({ targetDate: '2026-12-31', targetAmount: 12000 }), today);
    expect(p.monthlyNeeded).toBeCloseTo(1000);
  });

  it('aylık gereken: 1 Oca → 1 Tem = 6 ay', () => {
    const p = computeGoalProgress(goal({ targetDate: '2026-07-01', targetAmount: 6000 }), today);
    expect(p.monthlyNeeded).toBeCloseTo(1000);
  });

  it('aylık gereken: 31 Oca → 28 Şub = 1 ay; 15 gün kala = 1 ay', () => {
    const jan31 = new Date(2026, 0, 31);
    expect(
      computeGoalProgress(goal({ targetDate: '2026-02-28', targetAmount: 500 }), jan31).monthlyNeeded
    ).toBeCloseTo(500);
    expect(
      computeGoalProgress(goal({ targetDate: '2026-01-16', targetAmount: 500 }), today).monthlyNeeded
    ).toBeCloseTo(500);
  });

  it('aylık gereken: overdue / tamamlanmış / tarihsiz → null', () => {
    expect(computeGoalProgress(goal({ targetDate: '2025-12-01' }), today).monthlyNeeded).toBeNull();
    expect(
      computeGoalProgress(goal({ targetDate: '2026-06-01', currentAmount: 12000 }), today).monthlyNeeded
    ).toBeNull();
    expect(computeGoalProgress(goal({}), today).monthlyNeeded).toBeNull();
  });
});

// ──────────────────────────────────────────────
// Tekrarlayan kurallar / abonelikler
// ──────────────────────────────────────────────

describe('nextOccurrenceDate — ek kenar durumlar', () => {
  const base = { startDate: '2026-01-01', endDate: null as string | null };

  it('aylık 31: Oca 31 → Şub 28 → Mar 31 (son güne sığdırma sonraki ayı bozmaz)', () => {
    const rule = { ...base, frequency: 'monthly' as const, dayOfMonth: 31 };
    expect(nextOccurrenceDate(rule, new Date(2026, 0, 31))).toBe('2026-02-28');
    expect(nextOccurrenceDate(rule, new Date(2026, 1, 28))).toBe('2026-03-31');
  });

  it('yıllık 29 Şubat: artık olmayan yılda 28 Şubat, artık yılda 29', () => {
    const rule = { ...base, frequency: 'yearly' as const, monthOfYear: 2, dayOfMonth: 29 };
    expect(nextOccurrenceDate(rule, new Date(2026, 0, 1))).toBe('2026-02-28');
    expect(nextOccurrenceDate(rule, new Date(2027, 2, 1))).toBe('2028-02-29');
  });

  it('haftalık: yıl devri', () => {
    // 31 Aralık 2026 Perşembe → sonraki Pazartesi 4 Ocak 2027
    expect(
      nextOccurrenceDate({ ...base, frequency: 'weekly', dayOfWeek: 1 }, new Date(2026, 11, 31))
    ).toBe('2027-01-04');
  });

  it('DST (Europe/Berlin) günlük kural gün atlamaz/tekrarlamaz', () => {
    const prev = process.env.TZ;
    process.env.TZ = 'Europe/Berlin';
    try {
      expect(nextOccurrenceDate({ ...base, frequency: 'daily' }, new Date(2026, 9, 25))).toBe(
        '2026-10-26'
      );
      expect(
        countOccurrencesUpTo(
          { startDate: '2026-10-20', endDate: null, frequency: 'daily' },
          new Date(2026, 9, 30)
        )
      ).toBe(11);
    } finally {
      process.env.TZ = prev;
    }
  });
});

describe('abonelik yenilenme tarihleri', () => {
  it('nextRenewalDate: yenilenme bugünse bugünü döner; 31 → kısa ayda son gün', () => {
    expect(nextRenewalDate(sub({ dayOfMonth: 15 }), new Date(2026, 6, 15, 18))).toBe('2026-07-15');
    expect(nextRenewalDate(sub({ dayOfMonth: 31 }), new Date(2026, 3, 2))).toBe('2026-04-30');
    expect(nextRenewalDate(sub({ dayOfMonth: 31 }), new Date(2026, 11, 31, 1))).toBe('2026-12-31');
  });

  it('nextRenewalDate: yıllık 29 Şubat + gelecek başlangıç + bitiş tarihi', () => {
    expect(
      nextRenewalDate(sub({ frequency: 'yearly', monthOfYear: 2, dayOfMonth: 29 }), new Date(2026, 2, 1))
    ).toBe('2027-02-28');
    expect(nextRenewalDate(sub({ startDate: '2026-09-10', dayOfMonth: 5 }), new Date(2026, 6, 1))).toBe(
      '2026-10-05'
    );
    expect(nextRenewalDate(sub({ endDate: '2026-07-04', dayOfMonth: 5 }), new Date(2026, 6, 1))).toBeNull();
  });

  it('upcomingRenewalDates: ardışık 3 tarih, tekrarsız (31 → ay sonu)', () => {
    expect(upcomingRenewalDates(sub({ dayOfMonth: 31 }), 3, new Date(2026, 0, 15))).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ]);
  });

  it('upcomingRenewalDates: DST sonbahar günü (Europe/Berlin) tarihi çiftlemez', () => {
    const prev = process.env.TZ;
    process.env.TZ = 'Europe/Berlin';
    try {
      // 25 Ekim 2026 Berlin'de 25 saat sürer: yerel gece yarısı + 24 saat = aynı gün 23:00.
      expect(upcomingRenewalDates(sub({ dayOfMonth: 25 }), 3, new Date(2026, 9, 1))).toEqual([
        '2026-10-25',
        '2026-11-25',
        '2026-12-25',
      ]);
    } finally {
      process.env.TZ = prev;
    }
  });
});

describe('usePeriodStore.syncToToday — arka planda gün/ay dönünce', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { usePeriodStore } = require('@/stores/usePeriodStore') as typeof import('@/stores/usePeriodStore');

  it('bugünü izleyen ay filtresi yeni aya kayar', () => {
    usePeriodStore.setState({ filter: { type: 'month', anchorDate: '2026-07-01' }, followsToday: true });
    usePeriodStore.getState().syncToToday(new Date(2026, 7, 1, 0, 10));
    expect(usePeriodStore.getState().filter).toEqual({ type: 'month', anchorDate: '2026-08-01' });
  });

  it('kullanıcı geçmiş döneme gittiyse dokunulmaz; geri bugüne gelince yeniden izler', () => {
    usePeriodStore.setState({ filter: { type: 'month', anchorDate: '2026-07-01' }, followsToday: true });
    usePeriodStore.getState().goPrevious();
    expect(usePeriodStore.getState().followsToday).toBe(false);
    usePeriodStore.getState().syncToToday(new Date(2026, 7, 1));
    expect(usePeriodStore.getState().filter).toEqual({ type: 'month', anchorDate: '2026-06-01' });
    usePeriodStore.getState().goToday();
    expect(usePeriodStore.getState().followsToday).toBe(true);
  });

  it('özel aralık asla kaydırılmaz', () => {
    usePeriodStore.getState().setCustomRange('2026-07-01', '2026-07-10');
    usePeriodStore.getState().syncToToday(new Date(2027, 0, 1));
    expect(usePeriodStore.getState().filter).toEqual({
      type: 'custom',
      start: '2026-07-01',
      end: '2026-07-10',
    });
  });

  it('setFilter: geçmiş dönem bugünü izlemez, güncel dönem izler', () => {
    usePeriodStore.getState().setFilter({ type: 'month', anchorDate: '2020-01-01' });
    expect(usePeriodStore.getState().followsToday).toBe(false);
    usePeriodStore.getState().setFilter(getTodayPeriod('month'));
    expect(usePeriodStore.getState().followsToday).toBe(true);
  });
});
