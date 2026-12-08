import { fromCents, toCents } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import type { Account, AccountType, Transfer } from '@/types/account';
import type { Debt, DebtPayment } from '@/types/debt';
import type { Currency, Transaction } from '@/types/transaction';

// ───────────────────────── DB satırları ─────────────────────────

type AccountRow = {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  opening_balance: number | string;
  icon_key: string | null;
  credit_limit: number | string | null;
  statement_day: number | null;
  due_day: number | null;
  is_default: boolean;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

type TransferRow = {
  id: string;
  user_id: string;
  from_account_id: string;
  to_account_id: string;
  from_amount: number | string;
  to_amount: number | string;
  date: string;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export function rowToAccount(r: AccountRow): Account {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    type: r.type,
    currency: r.currency,
    openingBalance: fromCents(toCents(r.opening_balance)),
    iconKey: r.icon_key,
    creditLimit: r.credit_limit == null ? null : fromCents(toCents(r.credit_limit)),
    statementDay: r.statement_day,
    dueDay: r.due_day,
    isDefault: r.is_default,
    sortOrder: r.sort_order,
    archivedAt: r.archived_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function rowToTransfer(r: TransferRow): Transfer {
  return {
    id: r.id,
    userId: r.user_id,
    fromAccountId: r.from_account_id,
    toAccountId: r.to_account_id,
    fromAmount: fromCents(toCents(r.from_amount)),
    toAmount: fromCents(toCents(r.to_amount)),
    date: r.date,
    note: r.note,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error('Not authenticated');
  return userId;
}

/** PostgREST benzersizlik ihlali — istemci UUID'li kayıt zaten yazılmış (çevrimdışı tekrar). */
function isDuplicateKey(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

// ───────────────────────── Hesaplar ─────────────────────────

export async function listAccounts(): Promise<Account[]> {
  const { data, error } = await supabase
    .from('accounts')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as AccountRow[]).map(rowToAccount);
}

/** Verilen para biriminde varsayılan hesabı garanti eder (yoksa "Ana Hesap" oluşturur). */
export async function ensureDefaultAccount(currency: Currency): Promise<string> {
  const { data, error } = await supabase.rpc('ensure_my_default_account', {
    p_currency: currency,
  });
  if (error) throw error;
  return data as string;
}

export type AccountInput = {
  /** İstemci UUID'si — çevrimdışı kuyruk tekrar gönderirse çift hesap oluşmaz. */
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  openingBalance: number;
  iconKey?: string | null;
  creditLimit?: number | null;
  statementDay?: number | null;
  dueDay?: number | null;
};

/** Kart dışı türlerde kart alanları DB check'i gereği boş gönderilir. */
function cardFields(input: Pick<AccountInput, 'type' | 'creditLimit' | 'statementDay' | 'dueDay'>) {
  const isCard = input.type === 'credit_card';
  return {
    credit_limit: isCard ? (input.creditLimit ?? null) : null,
    statement_day: isCard ? (input.statementDay ?? null) : null,
    due_day: isCard ? (input.dueDay ?? null) : null,
  };
}

export async function createAccount(input: AccountInput): Promise<Account> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('accounts')
    .insert({
      id: input.id,
      user_id: userId,
      name: input.name.trim(),
      type: input.type,
      currency: input.currency,
      opening_balance: fromCents(toCents(input.openingBalance)),
      icon_key: input.iconKey ?? null,
      sort_order: Date.now() % 2_000_000_000,
      ...cardFields(input),
    })
    .select('*')
    .single();
  if (isDuplicateKey(error)) {
    const existing = await supabase.from('accounts').select('*').eq('id', input.id).single();
    if (existing.error) throw existing.error;
    return rowToAccount(existing.data as AccountRow);
  }
  if (error) throw error;
  return rowToAccount(data as AccountRow);
}

export type AccountPatch = Partial<Omit<AccountInput, 'id'>>;

export async function updateAccount(id: string, patch: AccountPatch): Promise<Account> {
  const db: Record<string, unknown> = {};
  if (patch.name !== undefined) db.name = patch.name.trim();
  if (patch.type !== undefined) db.type = patch.type;
  if (patch.currency !== undefined) db.currency = patch.currency;
  if (patch.openingBalance !== undefined) {
    db.opening_balance = fromCents(toCents(patch.openingBalance));
  }
  if (patch.iconKey !== undefined) db.icon_key = patch.iconKey;
  if (patch.type !== undefined) {
    Object.assign(db, cardFields({ ...patch, type: patch.type }));
  }
  const { data, error } = await supabase
    .from('accounts')
    .update(db)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return rowToAccount(data as AccountRow);
}

/** Arşivle/geri al. Geçmiş korunur; varsayılan hesap arşivlenemez (DB check). */
export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  const { error } = await supabase
    .from('accounts')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw error;
}

/** Yalnızca hiç işlemi/transferi olmayan hesap silinebilir (aksi halde FK hatası → arşivle). */
export async function deleteAccount(id: string): Promise<void> {
  const { error } = await supabase.from('accounts').delete().eq('id', id);
  if (error) throw error;
}

// ───────────────────────── Transferler ─────────────────────────

export async function listTransfers(): Promise<Transfer[]> {
  const { data, error } = await supabase
    .from('transfers')
    .select('*')
    .order('date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data as TransferRow[]).map(rowToTransfer);
}

export type TransferInput = {
  /** İstemci UUID'si — tekrar denemede çift transfer oluşmaz. */
  id: string;
  fromAccountId: string;
  toAccountId: string;
  fromAmount: number;
  toAmount: number;
  date: string;
  note?: string | null;
};

export async function createTransfer(input: TransferInput): Promise<Transfer> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('transfers')
    .insert({
      id: input.id,
      user_id: userId,
      from_account_id: input.fromAccountId,
      to_account_id: input.toAccountId,
      from_amount: fromCents(toCents(input.fromAmount)),
      to_amount: fromCents(toCents(input.toAmount)),
      date: input.date,
      note: input.note?.trim() || null,
    })
    .select('*')
    .single();
  if (isDuplicateKey(error)) {
    const existing = await supabase.from('transfers').select('*').eq('id', input.id).single();
    if (existing.error) throw existing.error;
    return rowToTransfer(existing.data as TransferRow);
  }
  if (error) throw error;
  return rowToTransfer(data as TransferRow);
}

export type TransferPatch = Partial<Omit<TransferInput, 'id'>>;

export async function updateTransfer(id: string, patch: TransferPatch): Promise<Transfer> {
  const db: Record<string, unknown> = {};
  if (patch.fromAccountId !== undefined) db.from_account_id = patch.fromAccountId;
  if (patch.toAccountId !== undefined) db.to_account_id = patch.toAccountId;
  if (patch.fromAmount !== undefined) db.from_amount = fromCents(toCents(patch.fromAmount));
  if (patch.toAmount !== undefined) db.to_amount = fromCents(toCents(patch.toAmount));
  if (patch.date !== undefined) db.date = patch.date;
  if (patch.note !== undefined) db.note = patch.note?.trim() || null;
  const { data, error } = await supabase
    .from('transfers')
    .update(db)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return rowToTransfer(data as TransferRow);
}

export async function deleteTransfer(id: string): Promise<void> {
  const { error } = await supabase.from('transfers').delete().eq('id', id);
  if (error) throw error;
}

// ───────────────────────── Bakiye (saf fonksiyonlar) ─────────────────────────

export type AccountBalance = {
  /** İşaretli güncel bakiye (kuruş). */
  balanceCents: number;
  /** Hesaba bağlı gelir/gider + transfer sayısı (silme yerine arşiv kararı için). */
  activityCount: number;
};

/**
 * Hesap bakiyeleri: başlangıç + gelir − gider − giden transfer + gelen transfer.
 * Tüm aritmetik kuruş cinsinden. Hesabı bilinmeyen (accountId null, ör. henüz senkronlanmamış
 * eski kayıt) işlemler o para birimindeki varsayılan hesaba sayılır — DB trigger'ı da aynı
 * kuralla bağlar, böylece çevrimdışı ve sunucu bakiyesi tutarlı kalır.
 */
/** Hesaba işaretli para hareketi (kuruş). Borç/alacak kayıtları bu biçimde bakiyeye girer. */
export type AccountFlow = { accountId: string; date: string; cents: number };

export function computeAccountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
  /** 0019: borç/alacak hareketleri (gelir/gider değildir, yalnızca bakiye). */
  extraFlows: readonly AccountFlow[] = []
): Map<string, AccountBalance> {
  const result = new Map<string, AccountBalance>();
  const defaultByCurrency = new Map<Currency, string>();
  for (const a of accounts) {
    result.set(a.id, { balanceCents: toCents(a.openingBalance), activityCount: 0 });
    if (a.isDefault) defaultByCurrency.set(a.currency, a.id);
  }

  const bump = (id: string | null | undefined, cents: number) => {
    if (!id) return;
    const entry = result.get(id);
    if (!entry) return;
    entry.balanceCents += cents;
    entry.activityCount += 1;
  };

  for (const tx of transactions) {
    const id = tx.accountId ?? defaultByCurrency.get(tx.currency);
    const cents = toCents(tx.amount);
    bump(id, tx.kind === 'income' ? cents : -cents);
  }
  for (const tr of transfers) {
    bump(tr.fromAccountId, -toCents(tr.fromAmount));
    bump(tr.toAccountId, toCents(tr.toAmount));
  }
  for (const f of extraFlows) bump(f.accountId, f.cents);
  return result;
}

export type DatedFlow = { date: string; cents: number };

/**
 * Hesap başına tarihli hareketler (başlangıç bakiyesi hariç) — ekstre ve geçmiş net varlık için.
 * computeAccountBalances ile aynı kurallar: hesabı boş işlem → para biriminin varsayılan hesabı.
 */
export function accountFlowsById(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
  extraFlows: readonly AccountFlow[] = []
): Map<string, DatedFlow[]> {
  const map = new Map<string, DatedFlow[]>();
  const defaultByCurrency = new Map<Currency, string>();
  for (const a of accounts) {
    map.set(a.id, []);
    if (a.isDefault) defaultByCurrency.set(a.currency, a.id);
  }
  const push = (id: string | null | undefined, date: string, cents: number) => {
    if (id) map.get(id)?.push({ date, cents });
  };
  for (const tx of transactions) {
    const cents = toCents(tx.amount);
    push(tx.accountId ?? defaultByCurrency.get(tx.currency), tx.date, tx.kind === 'income' ? cents : -cents);
  }
  for (const tr of transfers) {
    push(tr.fromAccountId, tr.date, -toCents(tr.fromAmount));
    push(tr.toAccountId, tr.date, toCents(tr.toAmount));
  }
  for (const f of extraFlows) push(f.accountId, f.date, f.cents);
  return map;
}

/**
 * İşlem listesini bir hesaba göre süzer. Hesabı boş (çevrimdışı / eski kayıt) işlemler o para
 * birimindeki varsayılan hesaba aittir — computeAccountBalances ile aynı kural, böylece
 * filtrelenen liste hesabın bakiyesiyle tutarlıdır.
 */
export function filterTransactionsByAccount<T extends Pick<Transaction, 'accountId' | 'currency'>>(
  transactions: readonly T[],
  account: Pick<Account, 'id' | 'currency' | 'isDefault'>
): T[] {
  return transactions.filter((tx) =>
    tx.accountId
      ? tx.accountId === account.id
      : account.isDefault && tx.currency === account.currency
  );
}

export type CreditCardSummary = {
  /** Ödenmesi gereken borç (≥ 0). */
  debtCents: number;
  /** Fazla ödeme / alacak (≥ 0). */
  creditCents: number;
  /** Kullanılabilir limit (limit tanımlı değilse null). Limit aşımında 0. */
  availableCents: number | null;
  /** Limit aşımı tutarı (≥ 0). */
  overLimitCents: number;
};

/**
 * Kredi kartı: negatif bakiye = borç, pozitif bakiye = fazla ödeme.
 * Kullanılabilir limit = limit − borç (alacak limiti artırmaz; bankalar farklı uygular).
 */
export function creditCardSummary(account: Account, balanceCents: number): CreditCardSummary {
  const debtCents = balanceCents < 0 ? -balanceCents : 0;
  const creditCents = balanceCents > 0 ? balanceCents : 0;
  if (account.creditLimit == null) {
    return { debtCents, creditCents, availableCents: null, overLimitCents: 0 };
  }
  const limitCents = toCents(account.creditLimit);
  return {
    debtCents,
    creditCents,
    availableCents: Math.max(0, limitCents - debtCents),
    overLimitCents: Math.max(0, debtCents - limitCents),
  };
}

export type CurrencyTotals = {
  currency: Currency;
  /** Nakit/banka/birikim hesaplarının toplamı (varlık). */
  assetsCents: number;
  /** Kredi kartı borçlarının toplamı (pozitif). */
  liabilitiesCents: number;
  /** Varlık − borç (kart alacakları dahil). İleride net varlık ekranının çekirdeği. */
  netCents: number;
};

/** Para birimi başına özet; farklı para birimleri ASLA toplanmaz. Arşivliler hariç. */
export function totalsByCurrency(
  accounts: readonly Account[],
  balances: Map<string, AccountBalance>
): CurrencyTotals[] {
  const map = new Map<Currency, CurrencyTotals>();
  for (const a of accounts) {
    if (a.archivedAt) continue;
    const bal = balances.get(a.id)?.balanceCents ?? 0;
    const t = map.get(a.currency) ?? {
      currency: a.currency,
      assetsCents: 0,
      liabilitiesCents: 0,
      netCents: 0,
    };
    if (a.type === 'credit_card') {
      if (bal < 0) t.liabilitiesCents += -bal;
      else t.assetsCents += bal;
    } else {
      t.assetsCents += bal;
    }
    t.netCents += bal;
    map.set(a.currency, t);
  }
  return Array.from(map.values());
}

/** Hesap ekranı sırası: varsayılan önce, sonra tür, sonra kullanıcı sırası. */
const TYPE_ORDER: Record<AccountType, number> = { cash: 0, bank: 1, savings: 2, credit_card: 3 };

export function sortAccounts(accounts: readonly Account[]): Account[] {
  return [...accounts].sort(
    (a, b) =>
      Number(b.isDefault) - Number(a.isDefault) ||
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
      a.sortOrder - b.sortOrder ||
      a.createdAt.localeCompare(b.createdAt)
  );
}

/** Bir hesabın geçmişi: işlemler + transferler, tarihe göre yeniden eskiye. */
export type AccountHistoryEntry =
  | { kind: 'transaction'; date: string; createdAt: string; transaction: Transaction }
  | {
      kind: 'transfer';
      date: string;
      createdAt: string;
      transfer: Transfer;
      direction: 'in' | 'out';
    }
  | {
      /** 0019: hesaba bağlı borç/alacak kaydı veya ödemesi (gelir/gider değil). */
      kind: 'debt';
      date: string;
      createdAt: string;
      debt: Debt;
      payment: DebtPayment | null;
      /** İşaretli bakiye etkisi (kuruş). */
      cents: number;
    };

export function accountHistory(
  account: Account,
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
  defaultAccountId?: string,
  debtRecords?: { debts: readonly Debt[]; payments: readonly DebtPayment[] }
): AccountHistoryEntry[] {
  const entries: AccountHistoryEntry[] = [];
  for (const tx of transactions) {
    const id = tx.accountId ?? (tx.currency === account.currency ? defaultAccountId : undefined);
    if (id === account.id) {
      entries.push({
        kind: 'transaction',
        date: tx.date,
        createdAt: tx.createdAt,
        transaction: tx,
      });
    }
  }
  for (const tr of transfers) {
    if (tr.fromAccountId === account.id || tr.toAccountId === account.id) {
      entries.push({
        kind: 'transfer',
        date: tr.date,
        createdAt: tr.createdAt,
        transfer: tr,
        direction: tr.toAccountId === account.id ? 'in' : 'out',
      });
    }
  }
  if (debtRecords) {
    const byId = new Map(debtRecords.debts.map((d) => [d.id, d]));
    for (const d of debtRecords.debts) {
      if (d.accountId !== account.id) continue;
      const c = toCents(d.amount);
      entries.push({
        kind: 'debt',
        date: d.startDate,
        createdAt: d.createdAt,
        debt: d,
        payment: null,
        cents: d.direction === 'lent' ? -c : c,
      });
    }
    for (const p of debtRecords.payments) {
      const d = byId.get(p.debtId);
      if (!d || p.accountId !== account.id) continue;
      const c = toCents(p.amount);
      entries.push({
        kind: 'debt',
        date: p.date,
        createdAt: p.createdAt,
        debt: d,
        payment: p,
        cents: d.direction === 'lent' ? c : -c,
      });
    }
  }
  return entries.sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
  );
}
