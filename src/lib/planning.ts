import { debtRemainingCents, paidByDebt } from '@/lib/debts';
import { fromISODate, toISODate } from '@/lib/format';
import { upcomingInstallments } from '@/lib/installments';
import { toCents } from '@/lib/money';
import { nextOccurrenceDate } from '@/lib/recurring';
import type { Account, Transfer } from '@/types/account';
import type { Debt, DebtPayment } from '@/types/debt';
import type { InstallmentPlan } from '@/types/installment';
import type { CategoryBudget, CategoryKind, Currency, RecurringRule, Transaction } from '@/types';

/**
 * Paket 2 — finansal planlama hesapları. Hepsi saf fonksiyon, kuruş tabanlı ve para birimi
 * başına: farklı para birimleri asla toplanmaz. Transferler gelir/gider değildir.
 */

// ──────────────────────────────────────────────
// Yaklaşan ödemeler (kurallar + kart son ödeme günleri)
// ──────────────────────────────────────────────

export type PlannedItem =
  | {
      type: 'rule';
      date: string;
      rule: RecurringRule;
      currency: Currency;
      kind: CategoryKind;
      amountCents: number;
    }
  | {
      type: 'card_due';
      date: string;
      account: Account;
      currency: Currency;
      kind: 'expense';
      /** Ekstre kalanı (ekstreli kart) ya da bugünkü kart borcu; tahmini ödeme tutarı. */
      amountCents: number;
    }
  | {
      /** Henüz karta yansımamış taksit (vadesinde sunucu gider olarak yazar). */
      type: 'installment';
      date: string;
      plan: InstallmentPlan;
      no: number;
      currency: Currency;
      kind: 'expense';
      amountCents: number;
    }
  | {
      /** Borç/alacak vadesi: borrowed → ödeyeceğim, lent → tahsil edeceğim (gelir/gider değil). */
      type: 'debt_due';
      date: string;
      debt: Debt;
      currency: Currency;
      kind: CategoryKind;
      amountCents: number;
    };

/** Kategorisi olan planlı öğeler (kural, taksit) için kategori kimliği. */
export function plannedItemCategoryId(item: PlannedItem): string | undefined {
  if (item.type === 'rule') return item.rule.categoryId;
  if (item.type === 'installment') return item.plan.categoryId;
  return undefined;
}

/** Listeler için kararlı anahtar. */
export function plannedItemKey(item: PlannedItem): string {
  switch (item.type) {
    case 'rule':
      return `rule-${item.rule.id}-${item.date}`;
    case 'card_due':
      return `card-${item.account.id}-${item.date}`;
    case 'installment':
      return `inst-${item.plan.id}-${item.no}`;
    case 'debt_due':
      return `debt-${item.debt.id}`;
  }
}

/** Bir kuralın `fromISO` (hariç) ile `toISO` (dahil) arasındaki tetiklenme tarihleri. */
export function ruleOccurrencesBetween(
  rule: RecurringRule,
  fromISO: string,
  toISO: string
): string[] {
  if (!rule.active) return [];
  const out: string[] = [];
  let cursor = fromISODate(fromISO);
  // Günlük kuralda bile aralık sınırlı (takvim en fazla ~42 gün ister); güvenlik sınırı.
  for (let i = 0; i < 400; i += 1) {
    const next = nextOccurrenceDate(rule, cursor);
    if (!next || next > toISO) break;
    out.push(next);
    cursor = fromISODate(next);
  }
  return out;
}

/** Kartın `dueDay`'ine göre aralıktaki son ödeme tarihleri (kısa ayda ayın son günü). */
export function cardDueDatesBetween(account: Account, fromISO: string, toISO: string): string[] {
  if (account.type !== 'credit_card' || account.dueDay == null || account.archivedAt) return [];
  const out: string[] = [];
  const from = fromISODate(fromISO);
  const to = fromISODate(toISO);
  for (
    let y = from.getFullYear(), m = from.getMonth();
    y < to.getFullYear() || (y === to.getFullYear() && m <= to.getMonth());
    m === 11 ? ((m = 0), (y += 1)) : (m += 1)
  ) {
    const last = new Date(y, m + 1, 0).getDate();
    const iso = toISODate(new Date(y, m, Math.min(account.dueDay, last)));
    if (iso > fromISO && iso <= toISO) out.push(iso);
  }
  return out;
}

/**
 * `fromISO` (hariç) – `toISO` (dahil) arasında henüz oluşmamış planlı kalemler, tarihe göre.
 * Sunucu tekrarlayan işlemleri bugüne kadar üretir; bu yüzden `fromISO` = bugün verilince
 * yalnızca gerçekten gelecekte olanlar döner (çift sayım yok).
 */
export function plannedItemsBetween(params: {
  rules: readonly RecurringRule[];
  accounts?: readonly Account[];
  /** Kart borcu (hesap id → kuruş, pozitif = borç). */
  cardDebtCents?: ReadonlyMap<string, number>;
  /** Ekstreli kartta son ödeme tutarı (verilmezse kart borcu). */
  cardDueAmount?: (account: Account, dueISO: string) => number;
  plans?: readonly InstallmentPlan[];
  debts?: readonly Debt[];
  payments?: readonly DebtPayment[];
  fromISO: string;
  toISO: string;
}): PlannedItem[] {
  const items: PlannedItem[] = [];
  for (const rule of params.rules) {
    for (const date of ruleOccurrencesBetween(rule, params.fromISO, params.toISO)) {
      items.push({
        type: 'rule',
        date,
        rule,
        currency: rule.currency,
        kind: rule.kind,
        amountCents: toCents(rule.amount),
      });
    }
  }
  for (const account of params.accounts ?? []) {
    for (const date of cardDueDatesBetween(account, params.fromISO, params.toISO)) {
      items.push({
        type: 'card_due',
        date,
        account,
        currency: account.currency,
        kind: 'expense',
        amountCents: Math.max(
          0,
          params.cardDueAmount
            ? params.cardDueAmount(account, date)
            : (params.cardDebtCents?.get(account.id) ?? 0)
        ),
      });
    }
  }
  for (const plan of params.plans ?? []) {
    for (const inst of upcomingInstallments(plan)) {
      if (inst.date <= params.fromISO || inst.date > params.toISO) continue;
      items.push({
        type: 'installment',
        date: inst.date,
        plan,
        no: inst.no,
        currency: plan.currency,
        kind: 'expense',
        amountCents: inst.cents,
      });
    }
  }
  if (params.debts?.length) {
    const paid = paidByDebt(params.payments ?? []);
    for (const debt of params.debts) {
      if (!debt.dueDate || debt.dueDate <= params.fromISO || debt.dueDate > params.toISO) continue;
      const left = debtRemainingCents(debt, paid);
      if (left === 0) continue;
      items.push({
        type: 'debt_due',
        date: debt.dueDate,
        debt,
        currency: debt.currency,
        kind: debt.direction === 'borrowed' ? 'expense' : 'income',
        amountCents: left,
      });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

/** İçinde bulunulan ayın son günü (ISO). Günlük pay ve "tüm yaklaşan ödemeler" aynı pencereyi kullanır. */
export function monthEndISO(today: Date = new Date()): string {
  return toISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
}

/**
 * Bir para birimindeki planlı gerçek ödemelerin toplamı (kuruş): gider kuralları ve
 * abonelikler, taksitler, kart son ödemeleri, ödenecek borçlar. Gelir kuralları ve
 * tahsil edilecek alacaklar sayılmaz; başka para birimleri toplanmaz.
 */
export function upcomingOutflowCents(items: readonly PlannedItem[], currency: Currency): number {
  let total = 0;
  for (const item of items) {
    if (item.currency === currency && item.kind === 'expense') total += item.amountCents;
  }
  return total;
}

// ──────────────────────────────────────────────
// Günlük harcanabilir tutar
// ──────────────────────────────────────────────

/** Bir bütçeli kategorinin bugünkü payı (bütçe temelinde). */
export type CategoryDaily = {
  categoryId: string;
  limitCents: number;
  spentBeforeTodayCents: number;
  spentTodayCents: number;
  upcomingCents: number;
  /** (limit − önceki harcama − yaklaşan) / kalan gün, aşağı yuvarlanır, en az 0. */
  dailyAllowanceCents: number;
  /** Pay − bugünkü harcama. Negatif → bu kategoride bugünkü pay aşıldı. */
  todayLeftCents: number;
  /** Limit − tüm harcama − yaklaşan. Negatif → kategori ay bütçesi aşıldı. */
  monthLeftCents: number;
};

export type SafeToSpend = {
  currency: Currency;
  /** budget: kategori bütçeleri; income: bu ayın geliri (bütçe yoksa). */
  basis: 'budget' | 'income';
  /** Aylık üst sınır (bütçe toplamı veya bu ayın geliri). */
  limitCents: number;
  /** Bu ay bugünden ÖNCE harcanan (budget temelinde yalnızca bütçeli kategoriler). */
  spentBeforeTodayCents: number;
  spentTodayCents: number;
  /**
   * Ay sonuna kadar (yarından itibaren) beklenen tekrarlayan giderler ve taksitler (budget
   * temelinde yalnızca bütçeli kategoriler). Planlama listesindeki 14 günlük pencereden farklıdır.
   */
  upcomingCents: number;
  /** budget temelinde bütçesiz kategorilerde bu ay (bugün dahil) harcanan; income temelinde 0. */
  outsideSpentCents: number;
  /** budget temelinde bütçesiz kategorilerde ay sonuna kadar yaklaşan; income temelinde 0. */
  outsideUpcomingCents: number;
  /** Ayın bugün dahil kalan gün sayısı. */
  daysLeft: number;
  /**
   * Bugün için ayrılan pay. Bütçe temelinde kategori paylarının toplamı; gelir temelinde
   * (gelir − önceki harcama − yaklaşan) / kalan gün.
   */
  dailyAllowanceCents: number;
  /**
   * Bugün kalan. Bütçe temelinde kategorilerin bugün kalanlarının toplamı; bir kategorideki aşım
   * diğerlerinin payını düşürmez (aşım `overTodayCents`'te). Gelir temelinde negatif olabilir.
   */
  todayLeftCents: number;
  /** Bugünkü payı aşılan tutar (bütçe temelinde aşan kategorilerin toplamı); yoksa 0. */
  overTodayCents: number;
  /** Bu ay ileri tarihli, elle girilmiş giderlerin toplamı (yaklaşan'a dahil; kapsam fark etmez). */
  scheduledTxCents: number;
  /** Bütçe temelinde kategori kategori bugünkü pay (bütçe sırasıyla); gelir temelinde boş. */
  byCategory: CategoryDaily[];
  /** Ay için kalan: limit − tüm harcama − yaklaşan. Negatif → aşım. */
  monthLeftCents: number;
};

/**
 * Bir para birimi için günlük harcanabilir tutar. Bütçe varsa bütçeli kategorilerle sınırlı
 * hesaplanır (kısmi bütçede kira gibi bütçesiz giderler tutarı yanlış eksiye çekmesin);
 * bütçe yoksa bu ayın geliri − tüm giderler. İkisi de yoksa null.
 */
export function computeSafeToSpend(params: {
  currency: Currency;
  budgets: readonly CategoryBudget[];
  transactions: readonly Transaction[];
  rules: readonly RecurringRule[];
  /** 0019: ay içinde vadesi gelecek taksitler de yaklaşan gidere girer (kart ödemesi girmez). */
  plans?: readonly InstallmentPlan[];
  today?: Date;
}): SafeToSpend | null {
  const today = params.today ?? new Date();
  const todayISO = toISODate(today);
  const ym = todayISO.slice(0, 7);
  const monthEnd = monthEndISO(today);
  const daysLeft =
    new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;

  const budgets = params.budgets.filter((b) => b.currency === params.currency);
  const budgetCategories = new Set(budgets.map((b) => b.categoryId));
  const basis: SafeToSpend['basis'] = budgets.length > 0 ? 'budget' : 'income';
  const counts = (categoryId: string) => basis === 'income' || budgetCategories.has(categoryId);

  const before = new Map<string, number>();
  const todayBy = new Map<string, number>();
  const upcomingBy = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  let incomeCents = 0;
  let spentBeforeTodayCents = 0;
  let spentTodayCents = 0;
  let outsideSpentCents = 0;
  // Bu ay içinde ileri tarihli, elle girilmiş giderler planlı ödeme gibi "yaklaşan"a sayılır: bütçe
  // kartı onları harcanmış sayar; günlük pay da saymazsa kart "₺2.400 kaldı" derken pay ₺2.500'den
  // hesaplanırdı. Tekrarlayan/taksit kaynaklı işlemler zaten kural/plan olarak yaklaşan'da → atlanır.
  const futureTx: { categoryId: string; cents: number }[] = [];
  for (const tx of params.transactions) {
    if (tx.currency !== params.currency || tx.date.slice(0, 7) !== ym) continue;
    if (tx.date > todayISO) {
      if (tx.kind === 'expense' && !tx.recurringRuleId && !tx.installmentPlanId) {
        futureTx.push({ categoryId: tx.categoryId, cents: toCents(tx.amount) });
      }
      continue;
    }
    const cents = toCents(tx.amount);
    if (tx.kind === 'income') {
      incomeCents += cents;
    } else if (counts(tx.categoryId)) {
      if (tx.date === todayISO) {
        spentTodayCents += cents;
        add(todayBy, tx.categoryId, cents);
      } else {
        spentBeforeTodayCents += cents;
        add(before, tx.categoryId, cents);
      }
    } else {
      outsideSpentCents += cents;
    }
  }

  const limitCents =
    basis === 'budget' ? budgets.reduce((s, b) => s + toCents(b.amount), 0) : incomeCents;
  if (limitCents <= 0) return null;

  let upcomingCents = 0;
  let outsideUpcomingCents = 0;
  for (const item of plannedItemsBetween({
    rules: params.rules.filter((r) => r.currency === params.currency && r.kind === 'expense'),
    plans: (params.plans ?? []).filter((p) => p.currency === params.currency),
    fromISO: todayISO,
    toISO: monthEnd,
  })) {
    const categoryId = plannedItemCategoryId(item);
    if (categoryId === undefined) continue;
    if (counts(categoryId)) {
      upcomingCents += item.amountCents;
      add(upcomingBy, categoryId, item.amountCents);
    } else outsideUpcomingCents += item.amountCents;
  }
  for (const f of futureTx) {
    if (counts(f.categoryId)) {
      upcomingCents += f.cents;
      add(upcomingBy, f.categoryId, f.cents);
    } else outsideUpcomingCents += f.cents;
  }

  const forTodayCents = limitCents - spentBeforeTodayCents - upcomingCents;

  // Bütçe temeli: her kategori kendi bütçesinden pay alır; aşım başka kategoriye taşınmaz.
  const byCategory: CategoryDaily[] =
    basis === 'budget'
      ? budgets.map((b) => {
          const limit = toCents(b.amount);
          const spentBefore = before.get(b.categoryId) ?? 0;
          const spentToday = todayBy.get(b.categoryId) ?? 0;
          const upcoming = upcomingBy.get(b.categoryId) ?? 0;
          const forToday = limit - spentBefore - upcoming;
          const allowance = Math.max(0, Math.floor(forToday / daysLeft));
          return {
            categoryId: b.categoryId,
            limitCents: limit,
            spentBeforeTodayCents: spentBefore,
            spentTodayCents: spentToday,
            upcomingCents: upcoming,
            dailyAllowanceCents: allowance,
            todayLeftCents: allowance - spentToday,
            monthLeftCents: forToday - spentToday,
          };
        })
      : [];

  let dailyAllowanceCents: number;
  let todayLeftCents: number;
  let overTodayCents: number;
  if (basis === 'budget') {
    dailyAllowanceCents = byCategory.reduce((s, c) => s + c.dailyAllowanceCents, 0);
    todayLeftCents = byCategory.reduce((s, c) => s + Math.max(0, c.todayLeftCents), 0);
    overTodayCents = byCategory.reduce((s, c) => s + Math.max(0, -c.todayLeftCents), 0);
  } else {
    dailyAllowanceCents = Math.max(0, Math.floor(forTodayCents / daysLeft));
    todayLeftCents = dailyAllowanceCents - spentTodayCents;
    overTodayCents = Math.max(0, -todayLeftCents);
  }
  return {
    currency: params.currency,
    basis,
    limitCents,
    spentBeforeTodayCents,
    spentTodayCents,
    upcomingCents,
    outsideSpentCents,
    outsideUpcomingCents,
    daysLeft,
    dailyAllowanceCents,
    todayLeftCents,
    overTodayCents,
    scheduledTxCents: futureTx.reduce((s, f) => s + f.cents, 0),
    byCategory,
    monthLeftCents: forTodayCents - spentTodayCents,
  };
}

// ──────────────────────────────────────────────
// Haftalık / aylık özet
// ──────────────────────────────────────────────

export type SummaryPeriod = 'week' | 'month';

/** Dönemin aralığı; `offset` 0 = içinde bulunulan, -1 = önceki. Hafta pazartesi başlar. */
export function summaryRange(
  period: SummaryPeriod,
  offset = 0,
  today: Date = new Date()
): { from: string; to: string } {
  if (period === 'month') {
    const m = today.getMonth() + offset;
    return {
      from: toISODate(new Date(today.getFullYear(), m, 1)),
      to: toISODate(new Date(today.getFullYear(), m + 1, 0)),
    };
  }
  const mondayShift = (today.getDay() + 6) % 7;
  const start = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - mondayShift + offset * 7
  );
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { from: toISODate(start), to: toISODate(end) };
}

export type CategoryTotal = { categoryId: string; cents: number };
export type AccountFlow = { accountId: string; incomeCents: number; expenseCents: number };

export type CurrencySummary = {
  currency: Currency;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  transactionCount: number;
  /** Gider kategorileri, büyükten küçüğe. */
  topCategories: CategoryTotal[];
  /** Hesap bazında gelir/gider (null hesap → para biriminin varsayılan hesabı). */
  byAccount: AccountFlow[];
  /** Dönem içi transfer sayısı (gelir/gider değildir, yalnızca bilgi). */
  transferCount: number;
};

/** Aralıktaki işlemlerin para birimi başına özeti. Para birimleri karışmaz. */
export function summarize(params: {
  transactions: readonly Transaction[];
  transfers?: readonly Transfer[];
  accounts?: readonly Account[];
  from: string;
  to: string;
}): CurrencySummary[] {
  const defaults = new Map<Currency, string>();
  const accountCurrency = new Map<string, Currency>();
  for (const a of params.accounts ?? []) {
    accountCurrency.set(a.id, a.currency);
    if (a.isDefault) defaults.set(a.currency, a.id);
  }

  const by = new Map<
    Currency,
    CurrencySummary & { cat: Map<string, number>; acc: Map<string, AccountFlow> }
  >();
  const bucket = (currency: Currency) => {
    let b = by.get(currency);
    if (!b) {
      b = {
        currency,
        incomeCents: 0,
        expenseCents: 0,
        netCents: 0,
        transactionCount: 0,
        topCategories: [],
        byAccount: [],
        transferCount: 0,
        cat: new Map(),
        acc: new Map(),
      };
      by.set(currency, b);
    }
    return b;
  };

  for (const tx of params.transactions) {
    if (tx.date < params.from || tx.date > params.to) continue;
    const b = bucket(tx.currency);
    const cents = toCents(tx.amount);
    b.transactionCount += 1;
    const accountId = tx.accountId ?? defaults.get(tx.currency) ?? '';
    const flow = b.acc.get(accountId) ?? { accountId, incomeCents: 0, expenseCents: 0 };
    if (tx.kind === 'income') {
      b.incomeCents += cents;
      flow.incomeCents += cents;
    } else {
      b.expenseCents += cents;
      flow.expenseCents += cents;
      b.cat.set(tx.categoryId, (b.cat.get(tx.categoryId) ?? 0) + cents);
    }
    if (accountId) b.acc.set(accountId, flow);
  }
  for (const tr of params.transfers ?? []) {
    if (tr.date < params.from || tr.date > params.to) continue;
    const currency = accountCurrency.get(tr.fromAccountId);
    if (currency) bucket(currency).transferCount += 1;
  }

  return Array.from(by.values())
    .map(({ cat, acc, ...s }) => ({
      ...s,
      netCents: s.incomeCents - s.expenseCents,
      topCategories: Array.from(cat, ([categoryId, cents]) => ({ categoryId, cents })).sort(
        (a, b) => b.cents - a.cents
      ),
      byAccount: Array.from(acc.values()).sort(
        (a, b) => b.expenseCents + b.incomeCents - (a.expenseCents + a.incomeCents)
      ),
    }))
    .sort((a, b) => b.transactionCount - a.transactionCount);
}

/** Önceki döneme göre değişim yüzdesi; önceki 0 ise null (sonsuz/anlamsız). */
export function percentChange(currentCents: number, previousCents: number): number | null {
  if (previousCents === 0) return null;
  return Math.round(((currentCents - previousCents) / previousCents) * 100);
}
