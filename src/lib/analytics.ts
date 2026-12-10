import { filterByCurrency } from '@/lib/currencyScope';
import { fromISODate, intlDateLocale, toISODate } from '@/lib/format';
import { computeGoalProgress } from '@/lib/goals';
import { getPeriodRange, periodDayCount } from '@/lib/period';
import type { Currency, Goal, Locale, Transaction } from '@/types';
import type { PeriodFilter } from '@/types/period';


const MS_DAY = 86_400_000;

/**
 * Gider tipi filtresi (brief 4.3): sabit = recurringRuleId dolu (kira/abonelik/taksit),
 * değişken = recurringRuleId null (market/restoran). Gelir bu ayrımdan etkilenmez.
 */
export type ExpenseType = 'all' | 'fixed' | 'variable';

/** Filtreyi yalnızca gider'lere uygular; gelir her zaman dahil kalır. */
export function filterByExpenseType(
  transactions: Transaction[],
  expenseType: ExpenseType
): Transaction[] {
  if (expenseType === 'all') {
    return transactions;
  }
  return transactions.filter((tx) => {
    if (tx.kind === 'income') {
      return true;
    }
    return expenseType === 'fixed'
      ? tx.recurringRuleId !== null
      : tx.recurringRuleId === null;
  });
}

export type CashFlowBucket = {
  /** X ekseni etiketi (locale'e göre: hafta günü / gün no / kısa ay) */
  label: string;
  income: number;
  expense: number;
  /** bucket anahtarı: günlük 'YYYY-MM-DD', aylık 'YYYY-MM' */
  date: string;
};

/**
 * Takvim dönemine göre gelir/gider zaman serisi (rolling-window DEĞİL). Bucket granülaritesi:
 *   day                  → tek gün (1 bucket)
 *   month                → ayın günleri (28-31 bucket, gün numarası etiketi)
 *   year / >31 gün custom→ aylık bucket (kısa ay etiketi)
 *   ≤31 gün custom       → günlük bucket
 * transactions zaten döneme göre filtrelenmiş gelir; burada bucket'lara dağıtılır.
 */
export function cashFlowSeries(
  transactions: Transaction[],
  filter: PeriodFilter,
  currency: Currency,
  locale: Locale = 'tr',
  expenseType: ExpenseType = 'all'
): { buckets: CashFlowBucket[] } {
  // Para birimi filtresi ÖNCE: bucket'lar asla farklı currency'leri karıştırmaz.
  transactions = filterByExpenseType(filterByCurrency(transactions, currency), expenseType);
  const { from, to } = getPeriodRange(filter);
  const start = fromISODate(from);
  const end = fromISODate(to);
  const totalDays = Math.round((end.getTime() - start.getTime()) / MS_DAY) + 1;

  const monthly = filter.type === 'year' || totalDays > 31;

  if (monthly) {
    const monthFmt = new Intl.DateTimeFormat(intlDateLocale(locale), { month: 'short' });
    const months: { key: string; label: string }[] = [];
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    const lastMonth = new Date(end.getFullYear(), end.getMonth(), 1);
    while (cursor <= lastMonth) {
      months.push({
        key: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
        label: monthFmt.format(cursor),
      });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    const agg = new Map<string, { income: number; expense: number }>();
    months.forEach((m) => agg.set(m.key, { income: 0, expense: 0 }));
    for (const tx of transactions) {
      const a = agg.get(tx.date.slice(0, 7));
      if (a) {
        if (tx.kind === 'income') a.income += tx.amount;
        else a.expense += tx.amount;
      }
    }
    return {
      buckets: months.map((m) => ({ label: m.label, date: m.key, ...agg.get(m.key)! })),
    };
  }

  // Günlük bucket'lar (gün numarası etiketi).
  const list: { iso: string; label: string }[] = [];
  let day = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (day <= end) {
    list.push({ iso: toISODate(day), label: String(day.getDate()) });
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  }
  const agg = new Map<string, { income: number; expense: number }>();
  list.forEach((x) => agg.set(x.iso, { income: 0, expense: 0 }));
  for (const tx of transactions) {
    const a = agg.get(tx.date);
    if (a) {
      if (tx.kind === 'income') a.income += tx.amount;
      else a.expense += tx.amount;
    }
  }
  return {
    buckets: list.map((x) => ({ label: x.label, date: x.iso, ...agg.get(x.iso)! })),
  };
}

/** Net birikim: gelir - gider (period'a göre filtrelenmiş transactions üzerinden). */
export function netSavings(
  transactions: Transaction[],
  currency: Currency,
  expenseType: ExpenseType = 'all'
): number {
  transactions = filterByExpenseType(filterByCurrency(transactions, currency), expenseType);
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.kind === 'income') income += tx.amount;
    else expense += tx.amount;
  }
  return income - expense;
}

/**
 * Ortalama günlük harcama: toplam gider / gün sayısı.
 *
 * Gün sayısı: dönem bugünü İÇERİYORSA (devam eden ay/yıl/özel aralık) dönem başından BUGÜNE
 * kadar geçen gün (dahil); aksi halde dönemin tam takvim gün sayısı. Eskiden her zaman tam
 * dönem kullanılıyordu → ayın 10'unda 700 harcama "700/31 = 22,6/gün" gibi ~3 kat düşük
 * görünüyordu.
 */
export function avgDailySpend(
  transactions: Transaction[],
  filter: PeriodFilter,
  currency: Currency,
  expenseType: ExpenseType = 'all',
  today: Date = new Date()
): number {
  transactions = filterByExpenseType(filterByCurrency(transactions, currency), expenseType);
  let expense = 0;
  for (const tx of transactions) {
    if (tx.kind === 'expense') expense += tx.amount;
  }
  const { from, to } = getPeriodRange(filter);
  const todayISO = toISODate(today);
  const days =
    from <= todayISO && todayISO <= to
      ? Math.round((fromISODate(todayISO).getTime() - fromISODate(from).getTime()) / MS_DAY) + 1
      : periodDayCount(filter);
  return expense / Math.max(1, days);
}

/**
 * Otomatik aylık birikim hedefi (Part 14, tasarım revizyonu). Kullanıcı manuel hedef SET ETMEZ:
 * gereken aylık birikim, son tarihi olan tamamlanmamış hedeflerin `monthlyNeeded` toplamından
 * (para birimi başına grup) türetilir. Kur dönüşümü YOK — her para birimi ayrı tutulur.
 *
 * Son tarihi geçmiş (veya bugün olan) tamamlanmamış hedefler YOK SAYILMAZ: kalan tutarın
 * tamamı "şimdi vadesi gelmiş" kabul edilip bu ayın gerekenine eklenir. Eskiden bunlar
 * atlanıyordu; hedefler gecikmişken kart "Hedefi aştı" diyebiliyordu.
 */
export type MonthlySavingsRequired = {
  /** Para birimi → o ay gereken toplam birikim (gecikmiş hedeflerin kalanı dahil). */
  byCurrency: Map<Currency, number>;
  /** Son tarihi olan, tamamlanmamış en az bir hedef var mı (kart/insight görünürlüğü). */
  hasAnyDeadline: boolean;
  /** Son tarihi geçmiş/bugün olan, kalanı > 0 hedef sayısı. */
  overdueCount: number;
};

export function computeMonthlySavingsRequired(
  goals: Goal[],
  today: Date = new Date()
): MonthlySavingsRequired {
  const byCurrency = new Map<Currency, number>();
  let hasAnyDeadline = false;
  let overdueCount = 0;

  for (const g of goals) {
    if (!g.targetDate || g.completedAt) continue;
    hasAnyDeadline = true;

    const progress = computeGoalProgress(g, today);
    let needed = progress.monthlyNeeded;
    if (
      needed === null &&
      !progress.isCompleted &&
      progress.daysUntilDeadline !== null &&
      progress.daysUntilDeadline <= 0 &&
      progress.remaining > 0
    ) {
      // Gecikmiş: kalan tutarın tamamı şimdi gerekli.
      needed = progress.remaining;
      overdueCount += 1;
    }
    if (needed === null || needed <= 0) continue;

    byCurrency.set(g.currency, (byCurrency.get(g.currency) ?? 0) + needed);
  }

  return { byCurrency, hasAnyDeadline, overdueCount };
}

/** Bu ayın gerçek net birikimi (gelir − gider), para birimi başına. Kur dönüşümü yok. */
export type MonthlyNetSavings = {
  byCurrency: Map<Currency, number>;
};

export function computeMonthlyNetSavings(
  transactions: Transaction[],
  today: Date = new Date()
): MonthlyNetSavings {
  const startOfMonthISO = toISODate(new Date(today.getFullYear(), today.getMonth(), 1));
  const endOfMonthISO = toISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  const byCurrency = new Map<Currency, number>();

  for (const tx of transactions) {
    // Üst sınır da şart: çağıranlar TÜM işlemleri verir; ileri ay tarihli (planlanmış) bir
    // gelir/gider bu ayın birikimine karışmamalı.
    if (tx.date < startOfMonthISO || tx.date > endOfMonthISO) continue;
    const signed = tx.kind === 'income' ? tx.amount : -tx.amount;
    byCurrency.set(tx.currency, (byCurrency.get(tx.currency) ?? 0) + signed);
  }
  return { byCurrency };
}

/**
 * Bu ay hedeflere gerçekten eklenen tutar (katkı geçmişinden), hedefin para birimi başına.
 * Gelir−gider farkı DEĞİLDİR. 'initial' (eski bakiye aktarımı) sayılmaz; çekilen tutarlar
 * (negatif katkı) düşülür. Silinmiş/bilinmeyen hedefin katkısı yok sayılır. Kur dönüşümü yok.
 */
export function computeMonthlyGoalContributions(
  contributions: readonly { goalId: string; amount: number; kind: string; contributedOn: string }[],
  goals: readonly Pick<Goal, 'id' | 'currency'>[],
  today: Date = new Date()
): MonthlyNetSavings {
  const startOfMonthISO = toISODate(new Date(today.getFullYear(), today.getMonth(), 1));
  const endOfMonthISO = toISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  const currencyOf = new Map(goals.map((g) => [g.id, g.currency] as const));
  const byCurrency = new Map<Currency, number>();
  for (const c of contributions) {
    if (c.kind === 'initial') continue;
    if (c.contributedOn < startOfMonthISO || c.contributedOn > endOfMonthISO) continue;
    const currency = currencyOf.get(c.goalId);
    if (!currency) continue;
    // Kuruş hassasiyetinde topla (kayan nokta birikimi olmasın).
    const cents = Math.round((byCurrency.get(currency) ?? 0) * 100) + Math.round(c.amount * 100);
    byCurrency.set(currency, cents / 100);
  }
  return { byCurrency };
}

/** Gereken vs gerçek karşılaştırma (UI/insight için), yalnızca gereken birikimi olan para birimleri. */
export type MonthlySavingsComparison = {
  currency: Currency;
  required: number;
  actual: number;
  /** (actual / required) * 100 */
  percent: number;
  status: 'over' | 'on-track' | 'behind';
};

export function compareMonthlySavings(
  required: MonthlySavingsRequired,
  actual: MonthlyNetSavings
): MonthlySavingsComparison[] {
  const results: MonthlySavingsComparison[] = [];

  for (const [currency, requiredAmount] of required.byCurrency) {
    if (requiredAmount <= 0) continue;
    const actualAmount = actual.byCurrency.get(currency) ?? 0;
    const percent = (actualAmount / requiredAmount) * 100;

    let status: MonthlySavingsComparison['status'];
    if (percent >= 100) status = 'over';
    else if (percent >= 90) status = 'on-track';
    else status = 'behind';

    results.push({ currency, required: requiredAmount, actual: actualAmount, percent, status });
  }
  return results;
}

export type TopCategory = {
  categoryId: string;
  total: number;
  percent: number; // toplam gidere oranı
};

/** En çok harcanan expense kategoriler (top N), toplam + yüzde. */
export function topCategories(
  transactions: Transaction[],
  currency: Currency,
  limit: number = 5,
  expenseType: ExpenseType = 'all'
): TopCategory[] {
  transactions = filterByExpenseType(filterByCurrency(transactions, currency), expenseType);
  let total = 0;
  const byCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.kind === 'expense') {
      total += tx.amount;
      byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) + tx.amount);
    }
  }
  return [...byCategory.entries()]
    .map(([categoryId, catTotal]) => ({
      categoryId,
      total: catTotal,
      percent: total > 0 ? (catTotal / total) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

/**
 * Dönem neti (gelir − gider) için önceki döneme göre yüzde değişim. Yalnız iki net aynı
 * işaretteyken anlamlıdır: artıdan eksiye geçişte (ör. geçen ay +€4.000, bu ay −€512)
 * "−%112,8" gibi −%100'ün altında, yanıltıcı bir yüzde çıkıyordu. Önceki net 0 ise ya da
 * işaret değiştiyse yüzde gösterilmez (null).
 */
export function netTrendPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  if (current !== 0 && Math.sign(current) !== Math.sign(previous)) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}
