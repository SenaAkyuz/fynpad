import type { AccountFlow } from '@/lib/accounts';
import { isMissingRelation } from '@/lib/installments';
import { fromCents, toCents } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import type { Debt, DebtDirection, DebtPayment } from '@/types/debt';
import type { Currency } from '@/types/transaction';

// ───────────────────────── DB satırları ─────────────────────────

type DebtRow = {
  id: string;
  user_id: string;
  direction: DebtDirection;
  person_name: string;
  amount: number | string;
  currency: Currency;
  account_id: string | null;
  start_date: string;
  due_date: string | null;
  note: string | null;
  paid_amount: number | string;
  settled_at: string | null;
  created_at: string;
  updated_at: string;
};

type DebtPaymentRow = {
  id: string;
  user_id: string;
  debt_id: string;
  amount: number | string;
  date: string;
  account_id: string | null;
  note: string | null;
  created_at: string;
};

const money = (v: number | string) => fromCents(toCents(v));

export function rowToDebt(r: DebtRow): Debt {
  return {
    id: r.id,
    userId: r.user_id,
    direction: r.direction,
    personName: r.person_name,
    amount: money(r.amount),
    currency: r.currency,
    accountId: r.account_id,
    startDate: r.start_date,
    dueDate: r.due_date,
    note: r.note,
    paidAmount: money(r.paid_amount),
    settledAt: r.settled_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function rowToDebtPayment(r: DebtPaymentRow): DebtPayment {
  return {
    id: r.id,
    userId: r.user_id,
    debtId: r.debt_id,
    amount: money(r.amount),
    date: r.date,
    accountId: r.account_id,
    note: r.note,
    createdAt: r.created_at,
  };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error('Not authenticated');
  return userId;
}

// ───────────────────────── Servis ─────────────────────────

export async function listDebts(): Promise<Debt[]> {
  const { data, error } = await supabase
    .from('debts')
    .select('*')
    .order('created_at', { ascending: false });
  if (isMissingRelation(error)) return [];
  if (error) throw error;
  return (data as DebtRow[]).map(rowToDebt);
}

export async function listDebtPayments(): Promise<DebtPayment[]> {
  const { data, error } = await supabase
    .from('debt_payments')
    .select('*')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });
  if (isMissingRelation(error)) return [];
  if (error) throw error;
  return (data as DebtPaymentRow[]).map(rowToDebtPayment);
}

export type DebtInput = {
  /** İstemci UUID'si — tekrar gönderimde çift kayıt oluşmaz. */
  id: string;
  direction: DebtDirection;
  personName: string;
  amount: number;
  currency: Currency;
  accountId?: string | null;
  startDate: string;
  dueDate?: string | null;
  note?: string | null;
};

export async function createDebt(input: DebtInput): Promise<Debt> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('debts')
    .insert({
      id: input.id,
      user_id: userId,
      direction: input.direction,
      person_name: input.personName.trim(),
      amount: fromCents(toCents(input.amount)),
      currency: input.currency,
      account_id: input.accountId ?? null,
      start_date: input.startDate,
      due_date: input.dueDate ?? null,
      note: input.note?.trim() || null,
    })
    .select('*')
    .single();
  if (error?.code === '23505') {
    const existing = await supabase.from('debts').select('*').eq('id', input.id).single();
    if (existing.error) throw existing.error;
    return rowToDebt(existing.data as DebtRow);
  }
  if (error) throw error;
  return rowToDebt(data as DebtRow);
}

/** Yön ve para birimi sonradan değişmez (DB kilidi); tutar ödenenin altına inemez. */
export type DebtPatch = Partial<
  Pick<DebtInput, 'personName' | 'amount' | 'accountId' | 'startDate' | 'dueDate' | 'note'>
>;

export async function updateDebt(id: string, patch: DebtPatch): Promise<Debt> {
  const db: Record<string, unknown> = {};
  if (patch.personName !== undefined) db.person_name = patch.personName.trim();
  if (patch.amount !== undefined) db.amount = fromCents(toCents(patch.amount));
  if (patch.accountId !== undefined) db.account_id = patch.accountId;
  if (patch.startDate !== undefined) db.start_date = patch.startDate;
  if (patch.dueDate !== undefined) db.due_date = patch.dueDate;
  if (patch.note !== undefined) db.note = patch.note?.trim() || null;
  const { data, error } = await supabase.from('debts').update(db).eq('id', id).select('*').single();
  if (error) throw error;
  return rowToDebt(data as DebtRow);
}

/** Borç ve ödeme geçmişi birlikte silinir (bağlı hesap bakiyeleri de geri döner). */
export async function deleteDebt(id: string): Promise<void> {
  const { error } = await supabase.from('debts').delete().eq('id', id);
  if (error) throw error;
}

export type DebtPaymentInput = {
  id: string;
  debtId: string;
  amount: number;
  date: string;
  accountId?: string | null;
  note?: string | null;
};

/** Kalanı aşan ödeme sunucuda reddedilir (debt_overpayment); tekrar gönderim tek ödemedir. */
export async function addDebtPayment(input: DebtPaymentInput): Promise<DebtPayment> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('debt_payments')
    .insert({
      id: input.id,
      user_id: userId,
      debt_id: input.debtId,
      amount: fromCents(toCents(input.amount)),
      date: input.date,
      account_id: input.accountId ?? null,
      note: input.note?.trim() || null,
    })
    .select('*')
    .single();
  if (error?.code === '23505') {
    const existing = await supabase.from('debt_payments').select('*').eq('id', input.id).single();
    if (existing.error) throw existing.error;
    return rowToDebtPayment(existing.data as DebtPaymentRow);
  }
  if (error) throw error;
  return rowToDebtPayment(data as DebtPaymentRow);
}

export async function deleteDebtPayment(id: string): Promise<void> {
  const { error } = await supabase.from('debt_payments').delete().eq('id', id);
  if (error) throw error;
}

// ───────────────────────── Saf hesaplar (kuruş) ─────────────────────────

/** Borç başına ödenen (istemci listesinden; çevrimdışı eklenenler dahil). */
export function paidByDebt(
  payments: readonly DebtPayment[],
  asOfISO?: string
): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of payments) {
    if (asOfISO && p.date > asOfISO) continue;
    map.set(p.debtId, (map.get(p.debtId) ?? 0) + toCents(p.amount));
  }
  return map;
}

/** Kalan (≥ 0). `asOfISO` verilirse o güne kadarki ödemelerle; başlamamış borç 0. */
export function debtRemainingCents(
  debt: Debt,
  paid: ReadonlyMap<string, number>,
  asOfISO?: string
): number {
  if (asOfISO && debt.startDate > asOfISO) return 0;
  return Math.max(0, toCents(debt.amount) - (paid.get(debt.id) ?? 0));
}

export type DebtTotals = {
  currency: Currency;
  /** Bana olan borç (alacak). */
  receivableCents: number;
  /** Benim borcum. */
  payableCents: number;
};

/** Para birimi başına açık alacak/borç; para birimleri karışmaz. */
export function debtTotalsByCurrency(
  debts: readonly Debt[],
  payments: readonly DebtPayment[],
  asOfISO?: string
): DebtTotals[] {
  const paid = paidByDebt(payments, asOfISO);
  const map = new Map<Currency, DebtTotals>();
  for (const d of debts) {
    const left = debtRemainingCents(d, paid, asOfISO);
    if (left === 0) continue;
    const t = map.get(d.currency) ?? { currency: d.currency, receivableCents: 0, payableCents: 0 };
    if (d.direction === 'lent') t.receivableCents += left;
    else t.payableCents += left;
    map.set(d.currency, t);
  }
  return Array.from(map.values());
}

/**
 * Borç kayıtlarının hesap bakiyesine etkisi (işaretli, kuruş). Gelir/gider değildir:
 *   lent: verilirken hesaptan çıkar (−), tahsilatta hesaba girer (+)
 *   borrowed: alınırken hesaba girer (+), ödemede hesaptan çıkar (−)
 */
export function debtAccountFlows(
  debts: readonly Debt[],
  payments: readonly DebtPayment[]
): AccountFlow[] {
  const out: AccountFlow[] = [];
  const byId = new Map(debts.map((d) => [d.id, d]));
  for (const d of debts) {
    if (!d.accountId) continue;
    const c = toCents(d.amount);
    out.push({ accountId: d.accountId, date: d.startDate, cents: d.direction === 'lent' ? -c : c });
  }
  for (const p of payments) {
    const d = byId.get(p.debtId);
    if (!d || !p.accountId) continue;
    const c = toCents(p.amount);
    out.push({ accountId: p.accountId, date: p.date, cents: d.direction === 'lent' ? c : -c });
  }
  return out;
}

/** Açık mı (kalan > 0)? Kapanış sunucuda da tutulur; çevrimdışı ödemeler için istemcide de. */
export function isDebtOpen(debt: Debt, paid: ReadonlyMap<string, number>): boolean {
  return debtRemainingCents(debt, paid) > 0;
}
