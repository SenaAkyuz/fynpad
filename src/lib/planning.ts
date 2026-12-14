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

/** İçinde bulunulan ayın son günü (ISO). Günlük pay ve yaklaşan ödemeler bu pencereyi kullanır. */
export function monthEndISO(today: Date = new Date()): string {
  return toISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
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

/**
 * "Bugün harcanabilir": kişinin elindeki paraya göre (bütçelerden bağımsız), tek para biriminde.
 *
 *   elindeki para (nakit + banka) − kart borcu − ay sonuna kadarki ödemeler = ay sonuna kadar kalan
 *   gün başında kalan ÷ bugün dahil kalan gün = günlük pay;  günlük pay − bugünkü harcama = sonuç
 *
 * Birikim hesapları ve henüz gelmemiş gelir sayılmaz.
 */
export type Spendable = {
  currency: Currency;
  /** Nakit ve banka hesaplarında bugün duran para (bugünkü hareketler dahil). */
  cashCents: number;
  /** Kredi kartlarının bugünkü borcu (≥ 0). */
  cardDebtCents: number;
  /** Yarından ay sonuna: tekrarlayan giderler, taksitler, ileri tarihli giderler; vadesi gelen borçlar. */
  upcomingCents: number;
  /** cash − cardDebt − upcoming: ay sonuna kadar kalan. Negatif → ödemeler parayı aşıyor. */
  monthLeftCents: number;
  spentTodayCents: number;
  /** Ayın bugün dahil kalan gün sayısı. */
  daysLeft: number;
  /** Bugünün payı, aşağı yuvarlanır, en az 0. */
  dailyAllowanceCents: number;
  /** Pay − bugünkü harcama. Negatif → bugünkü pay aşıldı. */
  todayLeftCents: number;
};

/** Ayın bugün dahil kalan gün sayısı. */
function daysLeftInMonth(today: Date): number {
  return new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;
}

/** Elle girilmiş, yarından ay sonuna kadarki gider mi? Kural/plan kaynaklılar zaten planlı kalemdir. */
function isScheduledExpense(tx: Transaction, todayISO: string, monthEnd: string): boolean {
  return (
    tx.kind === 'expense' &&
    tx.date > todayISO &&
    tx.date <= monthEnd &&
    !tx.recurringRuleId &&
    !tx.installmentPlanId
  );
}

/**
 * Nakit ve banka hesaplarında para görünmüyorsa null: bakiye girilmeden günlük tutar anlamsızdır
 * (ekran bakiye girmeye yönlendirir).
 */
export function computeSpendable(params: {
  currency: Currency;
  accounts: readonly Account[];
  /** Hesap başına tarihli hareketler (lib/accounts accountFlowsById). */
  flows: ReadonlyMap<string, readonly { date: string; cents: number }[]>;
  transactions: readonly Transaction[];
  rules: readonly RecurringRule[];
  plans?: readonly InstallmentPlan[];
  debts?: readonly Debt[];
  payments?: readonly DebtPayment[];
  today?: Date;
}): Spendable | null {
  const today = params.today ?? new Date();
  const todayISO = toISODate(today);
  const monthEnd = monthEndISO(today);
  const daysLeft = daysLeftInMonth(today);

  let cashCents = 0;
  let cardDebtCents = 0;
  // Birikim ve arşivli hesaplardan çıkan para elindeki parayı azaltmaz.
  const ignored = new Set<string>();
  for (const a of params.accounts) {
    if (a.archivedAt || a.type === 'savings') {
      ignored.add(a.id);
      continue;
    }
    if (a.currency !== params.currency) continue;
    let balance = toCents(a.openingBalance);
    for (const f of params.flows.get(a.id) ?? []) if (f.date <= todayISO) balance += f.cents;
    if (a.type === 'credit_card') cardDebtCents += Math.max(0, -balance);
    else cashCents += balance;
  }
  const inScope = (x: { currency: Currency; accountId?: string | null }) =>
    x.currency === params.currency && !(x.accountId && ignored.has(x.accountId));

  let spentTodayCents = 0;
  let upcomingCents = 0;
  for (const tx of params.transactions) {
    if (!inScope(tx)) continue;
    if (tx.kind === 'expense' && tx.date === todayISO) spentTodayCents += toCents(tx.amount);
    else if (isScheduledExpense(tx, todayISO, monthEnd)) upcomingCents += toCents(tx.amount);
  }
  // Gün içinde son kuruşunu harcayan kişi "bakiye yok" ekranına düşmesin diye gün başına bakılır.
  if (cashCents + spentTodayCents <= 0) return null;

  for (const item of plannedItemsBetween({
    rules: params.rules.filter((r) => r.kind === 'expense' && inScope(r)),
    plans: (params.plans ?? []).filter(inScope),
    fromISO: todayISO,
    toISO: monthEnd,
  })) {
    upcomingCents += item.amountCents;
  }
  // Ödenecek borçlar: vadesi bugün ya da geçmiş olan da sayılır; ödenmedikçe para hâlâ ayrılmalı.
  const paid = paidByDebt(params.payments ?? []);
  for (const debt of params.debts ?? []) {
    if (debt.direction !== 'borrowed' || debt.currency !== params.currency) continue;
    if (!debt.dueDate || debt.dueDate > monthEnd) continue;
    upcomingCents += debtRemainingCents(debt, paid);
  }

  const monthLeftCents = cashCents - cardDebtCents - upcomingCents;
  const dailyAllowanceCents = Math.max(
    0,
    Math.floor((monthLeftCents + spentTodayCents) / daysLeft)
  );
  return {
    currency: params.currency,
    cashCents,
    cardDebtCents,
    upcomingCents,
    monthLeftCents,
    spentTodayCents,
    daysLeft,
    dailyAllowanceCents,
    todayLeftCents: dailyAllowanceCents - spentTodayCents,
  };
}

/**
 * Bütçe kartlarındaki "Bugün": her bütçe kendi kalanından pay alır, (limit − bugünden önceki harcama
 * − ay sonuna kadarki planlı ödemeler) ÷ kalan gün. Bir kategorideki aşım diğerini etkilemez.
 */
export function computeCategoryDaily(params: {
  budgets: readonly CategoryBudget[];
  transactions: readonly Transaction[];
  rules: readonly RecurringRule[];
  plans?: readonly InstallmentPlan[];
  today?: Date;
}): CategoryDaily[] {
  const today = params.today ?? new Date();
  const todayISO = toISODate(today);
  const ym = todayISO.slice(0, 7);
  const monthEnd = monthEndISO(today);
  const daysLeft = daysLeftInMonth(today);

  const key = (categoryId: string, currency: Currency) => `${categoryId}|${currency}`;
  const before = new Map<string, number>();
  const todayBy = new Map<string, number>();
  const upcomingBy = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  for (const tx of params.transactions) {
    if (tx.kind !== 'expense' || tx.date.slice(0, 7) !== ym) continue;
    const k = key(tx.categoryId, tx.currency);
    const cents = toCents(tx.amount);
    if (tx.date < todayISO) add(before, k, cents);
    else if (tx.date === todayISO) add(todayBy, k, cents);
    // Kart ileri tarihli gideri harcanmış sayar; pay da aynı tutarı düşer.
    else if (isScheduledExpense(tx, todayISO, monthEnd)) add(upcomingBy, k, cents);
  }
  for (const item of plannedItemsBetween({
    rules: params.rules.filter((r) => r.kind === 'expense'),
    plans: params.plans,
    fromISO: todayISO,
    toISO: monthEnd,
  })) {
    const categoryId = plannedItemCategoryId(item);
    if (categoryId !== undefined) add(upcomingBy, key(categoryId, item.currency), item.amountCents);
  }

  return params.budgets.map((b) => {
    const k = key(b.categoryId, b.currency);
    const limitCents = toCents(b.amount);
    const spentBeforeTodayCents = before.get(k) ?? 0;
    const spentTodayCents = todayBy.get(k) ?? 0;
    const upcomingCents = upcomingBy.get(k) ?? 0;
    const forToday = limitCents - spentBeforeTodayCents - upcomingCents;
    const dailyAllowanceCents = Math.max(0, Math.floor(forToday / daysLeft));
    return {
      categoryId: b.categoryId,
      limitCents,
      spentBeforeTodayCents,
      spentTodayCents,
      upcomingCents,
      dailyAllowanceCents,
      todayLeftCents: dailyAllowanceCents - spentTodayCents,
      monthLeftCents: forToday - spentTodayCents,
    };
  });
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
