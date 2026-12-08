import { fromISODate, toISODate } from '@/lib/format';
import { fromCents, toCents } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import type { InstallmentPlan, InstallmentStatus } from '@/types/installment';
import type { Currency } from '@/types/transaction';

// ───────────────────────── DB satırı ─────────────────────────

type InstallmentPlanRow = {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string;
  currency: Currency;
  total_amount: number | string;
  installment_count: number;
  purchase_date: string;
  note: string | null;
  status: InstallmentStatus;
  generated_count: number;
  posted_amount: number | string;
  refunded_amount: number | string;
  ended_on: string | null;
  created_at: string;
  updated_at: string;
};

const money = (v: number | string) => fromCents(toCents(v));

export function rowToInstallmentPlan(r: InstallmentPlanRow): InstallmentPlan {
  return {
    id: r.id,
    userId: r.user_id,
    accountId: r.account_id,
    categoryId: r.category_id,
    currency: r.currency,
    totalAmount: money(r.total_amount),
    installmentCount: r.installment_count,
    purchaseDate: r.purchase_date,
    note: r.note,
    status: r.status,
    generatedCount: r.generated_count,
    postedAmount: money(r.posted_amount),
    refundedAmount: money(r.refunded_amount),
    endedOn: r.ended_on,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** 0019 henüz uygulanmadıysa tablo/fonksiyon yok → özellik boş görünür, uygulama çalışır. */
export function isMissingRelation(error: { code?: string } | null): boolean {
  return (
    error?.code === 'PGRST205' ||
    error?.code === '42P01' ||
    error?.code === 'PGRST202' ||
    error?.code === '42883'
  );
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) throw new Error('Not authenticated');
  return userId;
}

// ───────────────────────── Servis ─────────────────────────

export async function listInstallmentPlans(): Promise<InstallmentPlan[]> {
  const { data, error } = await supabase
    .from('installment_plans')
    .select('*')
    .order('purchase_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (isMissingRelation(error)) return [];
  if (error) throw error;
  return (data as InstallmentPlanRow[]).map(rowToInstallmentPlan);
}

export type InstallmentPlanInput = {
  /** İstemci UUID'si — çevrimdışı kuyruk tekrar gönderirse çift plan oluşmaz. */
  id: string;
  accountId: string;
  categoryId: string;
  currency: Currency;
  totalAmount: number;
  installmentCount: number;
  purchaseDate: string;
  note?: string | null;
};

/**
 * Plan oluşturur; sunucu vadesi gelen taksitleri (genelde 1.) aynı işlemde gider olarak yazar.
 */
export async function createInstallmentPlan(input: InstallmentPlanInput): Promise<InstallmentPlan> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('installment_plans')
    .insert({
      id: input.id,
      user_id: userId,
      account_id: input.accountId,
      category_id: input.categoryId,
      currency: input.currency,
      total_amount: fromCents(toCents(input.totalAmount)),
      installment_count: input.installmentCount,
      purchase_date: input.purchaseDate,
      note: input.note?.trim() || null,
    })
    .select('*')
    .single();
  if (error?.code === '23505') {
    const existing = await supabase
      .from('installment_plans')
      .select('*')
      .eq('id', input.id)
      .single();
    if (existing.error) throw existing.error;
    return rowToInstallmentPlan(existing.data as InstallmentPlanRow);
  }
  if (error) throw error;
  return rowToInstallmentPlan(data as InstallmentPlanRow);
}

/** Erken kapatma: kalan borç bugün tek işlem olarak karta yansır. Tekrar çağrı etkisiz. */
export async function closeInstallmentPlan(id: string): Promise<InstallmentPlan> {
  const { data, error } = await supabase.rpc('close_my_installment_plan', { p_plan_id: id });
  if (error) throw error;
  return rowToInstallmentPlan(data as InstallmentPlanRow);
}

/** İptal: alışveriş geri alınır, işlenmiş taksitler silinir. Tekrar çağrı etkisiz. */
export async function cancelInstallmentPlan(id: string): Promise<InstallmentPlan> {
  const { data, error } = await supabase.rpc('cancel_my_installment_plan', { p_plan_id: id });
  if (error) throw error;
  return rowToInstallmentPlan(data as InstallmentPlanRow);
}

/**
 * Kısmi iade: işlenmemiş kalandan düşer. `expectedRefunded` = ekranda görülen iade toplamı;
 * aynı istek iki kez giderse ikincisi etkisiz kalır.
 */
export async function refundInstallmentPlan(
  id: string,
  amount: number,
  expectedRefunded: number
): Promise<InstallmentPlan> {
  const { data, error } = await supabase.rpc('refund_my_installment_plan', {
    p_plan_id: id,
    p_amount: fromCents(toCents(amount)),
    p_expected_refunded: fromCents(toCents(expectedRefunded)),
  });
  if (error) throw error;
  return rowToInstallmentPlan(data as InstallmentPlanRow);
}

// ───────────────────────── Saf hesaplar (kuruş) ─────────────────────────

/** n. taksit tarihi: alışveriş günü + (n−1) ay; kısa ayda ayın son günü (Postgres ile aynı). */
export function installmentDueDate(purchaseISO: string, no: number): string {
  const p = fromISODate(purchaseISO);
  const first = new Date(p.getFullYear(), p.getMonth() + no - 1, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toISODate(new Date(first.getFullYear(), first.getMonth(), Math.min(p.getDate(), last)));
}

/** Karta henüz yansımamış kalan borç (aktif olmayan planlarda 0). */
export function unpostedRemainingCents(plan: InstallmentPlan): number {
  if (plan.status !== 'active') return 0;
  return Math.max(
    0,
    toCents(plan.totalAmount) - toCents(plan.refundedAmount) - toCents(plan.postedAmount)
  );
}

export type ScheduledInstallment = { no: number; date: string; cents: number };

/**
 * Henüz işlenmemiş taksitler — sunucuyla aynı bölüşüm: her adımda kalan / kalan adet,
 * kuruş artığı sıradaki taksite. Toplamları her zaman `unpostedRemainingCents`'e eşittir.
 */
export function upcomingInstallments(plan: InstallmentPlan): ScheduledInstallment[] {
  const out: ScheduledInstallment[] = [];
  let remaining = unpostedRemainingCents(plan);
  if (remaining === 0) return out;
  for (let no = plan.generatedCount + 1; no <= plan.installmentCount; no += 1) {
    const left = plan.installmentCount - no + 1;
    const cents = remaining - Math.floor(remaining / left) * (left - 1);
    remaining -= cents;
    if (cents > 0) out.push({ no, date: installmentDueDate(plan.purchaseDate, no), cents });
  }
  return out;
}

/** Yeni plan için bölüşüm önizlemesi (hızlı ekleme ekranı). */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (count < 1 || totalCents <= 0) return [];
  const base = Math.floor(totalCents / count);
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? totalCents - base * (count - 1) : base
  );
}

/** Kartın aktif planlarındaki işlenmemiş toplam (kullanılabilir limitten düşer). */
export function unpostedByAccount(plans: readonly InstallmentPlan[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const p of plans) {
    const c = unpostedRemainingCents(p);
    if (c > 0) map.set(p.accountId, (map.get(p.accountId) ?? 0) + c);
  }
  return map;
}

export const INSTALLMENT_COUNTS = [2, 3, 4, 5, 6, 9, 12, 18, 24, 36] as const;
