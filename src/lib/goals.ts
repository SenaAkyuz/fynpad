import { fromISODate, toISODate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Currency, Goal, GoalProgress } from '@/types';

const MS_DAY = 86_400_000;

/** DB satırı (snake_case) → app tipi (camelCase). */
type GoalRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  target_amount: number | string; // numeric PostgREST'te string gelebilir
  current_amount: number | string;
  currency: Currency;
  target_date: string | null;
  icon_key: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

function rowToGoal(r: GoalRow): Goal {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    description: r.description ?? null,
    targetAmount: Number(r.target_amount),
    currentAmount: Number(r.current_amount),
    currency: r.currency,
    targetDate: r.target_date,
    iconKey: r.icon_key,
    completedAt: r.completed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const userId = data.user?.id;
  if (!userId) {
    throw new Error('Not authenticated');
  }
  return userId;
}

async function getGoalRow(id: string): Promise<GoalRow> {
  const { data, error } = await supabase.from('goals').select('*').eq('id', id).single();
  if (error) {
    throw error;
  }
  return data as GoalRow;
}

/**
 * RLS: sadece kullanıcının kendi hedefleri. Sıralama: aktifler (completed_at null) önce,
 * sonra son tarih artan (tarihsizler sona), eşitlikte oluşturma sırası.
 */
export async function listGoals(): Promise<Goal[]> {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .order('completed_at', { ascending: true, nullsFirst: true })
    .order('target_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });
  if (error) {
    throw error;
  }
  return (data as GoalRow[]).map(rowToGoal);
}

export type GoalInput = {
  name: string;
  description?: string | null;
  targetAmount: number;
  currency: Currency;
  targetDate?: string | null;
  iconKey?: string | null;
  currentAmount?: number;
};

export async function createGoal(input: GoalInput): Promise<Goal> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      name: input.name,
      description: input.description ?? null,
      target_amount: input.targetAmount,
      current_amount: input.currentAmount ?? 0,
      currency: input.currency,
      target_date: input.targetDate ?? null,
      icon_key: input.iconKey ?? null,
    })
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return rowToGoal(data as GoalRow);
}

export type GoalPatch = Partial<{
  name: string;
  description: string | null;
  targetAmount: number;
  currentAmount: number;
  currency: Currency;
  targetDate: string | null;
  iconKey: string | null;
}>;

/** Partial update — completed_at DB trigger ile (current vs target) otomatik yönetilir. */
export async function updateGoal(input: { id: string } & GoalPatch): Promise<Goal> {
  const { id, ...patch } = input;
  const dbPatch: Record<string, unknown> = {};
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.description !== undefined) dbPatch.description = patch.description;
  if (patch.targetAmount !== undefined) dbPatch.target_amount = patch.targetAmount;
  if (patch.currentAmount !== undefined) dbPatch.current_amount = patch.currentAmount;
  if (patch.currency !== undefined) dbPatch.currency = patch.currency;
  if (patch.targetDate !== undefined) dbPatch.target_date = patch.targetDate;
  if (patch.iconKey !== undefined) dbPatch.icon_key = patch.iconKey;

  const { data, error } = await supabase
    .from('goals')
    .update(dbPatch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw error;
  }
  return rowToGoal(data as GoalRow);
}

export async function deleteGoal(id: string): Promise<void> {
  const { error } = await supabase.from('goals').delete().eq('id', id);
  if (error) {
    throw error;
  }
}

/** Hedefe birikim ekle. `contributionId` verilirse katkı geçmişine yazılır (0018). */
export async function addToGoal(id: string, amount: number, contributionId?: string): Promise<Goal> {
  if (contributionId) {
    return contributeToGoal({ id: contributionId, goalId: id, amount });
  }
  const row = await getGoalRow(id);
  const next = Number(row.current_amount) + amount;
  return updateGoal({ id, currentAmount: next });
}

/** Hedeften düş (en fazla mevcut tutar kadar). `contributionId` → katkı geçmişine eksi kayıt. */
export async function subtractFromGoal(
  id: string,
  amount: number,
  contributionId?: string
): Promise<Goal> {
  if (contributionId) {
    return contributeToGoal({ id: contributionId, goalId: id, amount: -amount });
  }
  const row = await getGoalRow(id);
  const next = Math.max(0, Number(row.current_amount) - amount);
  return updateGoal({ id, currentAmount: next });
}

// ──────────────────────────────────────────────
// Katkı geçmişi (0018)
// ──────────────────────────────────────────────

export type GoalContributionKind = 'manual' | 'initial' | 'adjustment';

export type GoalContribution = {
  id: string;
  goalId: string;
  userId: string;
  /** İşaretli: + ekleme, − çekme. */
  amount: number;
  kind: GoalContributionKind;
  note: string | null;
  /** 'YYYY-MM-DD' */
  contributedOn: string;
  createdAt: string;
};

type GoalContributionRow = {
  id: string;
  goal_id: string;
  user_id: string;
  amount: number | string;
  kind: GoalContributionKind;
  note: string | null;
  contributed_on: string;
  created_at: string;
};

function rowToContribution(r: GoalContributionRow): GoalContribution {
  return {
    id: r.id,
    goalId: r.goal_id,
    userId: r.user_id,
    amount: Number(r.amount),
    kind: r.kind,
    note: r.note,
    contributedOn: r.contributed_on,
    createdAt: r.created_at,
  };
}

/** Tablo henüz yoksa (0018 uygulanmamış sunucu) PostgREST/Postgres hata kodları. */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01';
}

/**
 * Katkı ekler; sunucu tetikleyicisi hedef tutarını günceller (çekmede mevcut tutarla sınırlı).
 * İstemci kimliği sabit → çevrimdışı tekrar/çift dokunma tek katkı (23505 yok sayılır).
 * 0018 yoksa eski yola (current_amount güncelleme) düşer; veri kaybı olmaz.
 */
export async function contributeToGoal(input: {
  id: string;
  goalId: string;
  amount: number;
  note?: string | null;
  contributedOn?: string;
}): Promise<Goal> {
  const userId = await requireUserId();
  const { error } = await supabase.from('goal_contributions').insert({
    id: input.id,
    goal_id: input.goalId,
    user_id: userId,
    amount: input.amount,
    note: input.note ?? null,
    contributed_on: input.contributedOn ?? toISODate(new Date()),
  });
  if (error && error.code !== '23505') {
    if (isMissingTable(error)) {
      return input.amount >= 0
        ? addToGoal(input.goalId, input.amount)
        : subtractFromGoal(input.goalId, -input.amount);
    }
    throw error;
  }
  return rowToGoal(await getGoalRow(input.goalId));
}

/**
 * Tarih aralığındaki (dahil) hedef katkıları, tüm hedefler. 'initial' kayıtları dahil değildir:
 * bunlar 0018 öncesi mevcut bakiyenin tek seferlik aktarımıdır, o ayın birikimi değildir.
 * 0018 yoksa null: katkı geçmişi bilinmiyor (0 katkı gibi gösterilmemeli).
 */
export async function listGoalContributionsBetween(
  fromISO: string,
  toISO: string
): Promise<GoalContribution[] | null> {
  const { data, error } = await supabase
    .from('goal_contributions')
    .select('*')
    .gte('contributed_on', fromISO)
    .lte('contributed_on', toISO)
    .in('kind', ['manual', 'adjustment']);
  if (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
  return (data as GoalContributionRow[]).map(rowToContribution);
}

/** Hedefin katkı geçmişi, yeniden eskiye. 0018 yoksa boş liste. */
export async function listGoalContributions(goalId: string): Promise<GoalContribution[]> {
  const { data, error } = await supabase
    .from('goal_contributions')
    .select('*')
    .eq('goal_id', goalId)
    .order('contributed_on', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
  return (data as GoalContributionRow[]).map(rowToContribution);
}

/** Bir para birimindeki tüm hedeflerin birleşik ilerlemesi. */
export type CurrencyTotal = {
  currency: Currency;
  currentAmount: number;
  targetAmount: number;
  /** 0-100, 100'de clamp */
  percent: number;
  goalCount: number;
};

export type TotalGoalProgress = {
  /** Her para birimi için ayrı satır (conversion YOK — multi-currency güvenli). */
  byCurrency: CurrencyTotal[];
  isSingleCurrency: boolean;
  totalGoals: number;
  completedGoals: number;
};

/**
 * Hedefleri para birimine göre gruplayıp her grubun toplam current/target + yüzdesini döner.
 * Farklı para birimleri TOPLANMAZ (kur dönüşümü yok) — UI her birini ayrı gösterir.
 */
export function computeTotalGoalProgress(goals: Goal[]): TotalGoalProgress {
  const groups = new Map<Currency, { current: number; target: number; count: number }>();

  for (const g of goals) {
    const group = groups.get(g.currency) ?? { current: 0, target: 0, count: 0 };
    group.current += g.currentAmount;
    group.target += g.targetAmount;
    group.count += 1;
    groups.set(g.currency, group);
  }

  const byCurrency: CurrencyTotal[] = Array.from(groups.entries()).map(([currency, g]) => ({
    currency,
    currentAmount: g.current,
    targetAmount: g.target,
    percent: g.target > 0 ? Math.min((g.current / g.target) * 100, 100) : 0,
    goalCount: g.count,
  }));

  return {
    byCurrency,
    isSingleCurrency: byCurrency.length === 1,
    totalGoals: goals.length,
    completedGoals: goals.filter((g) => g.completedAt !== null).length,
  };
}

/**
 * Bugünden son tarihe kalan TAKVİM ayı sayısı (en az 1); yarım kalan ay tam ay sayılır.
 *   1 Oca → 1 Şub = 1 · 1 Oca → 31 Ara = 12 · 1 Oca → 1 Tem = 6 · 31 Oca → 28 Şub = 1
 * Eskiden ceil(gün / 30) kullanılıyordu: 1 Oca → 1 Şub (31 gün) "2 ay" → gereken aylık
 * birikim YARIYA iniyordu; 1 Oca → 31 Ara (364 gün) 13 ay → ~%8 eksik gösteriyordu.
 */
function monthsUntil(today: Date, target: Date): number {
  let months =
    (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth());
  // Hedef günü bugünün gününden ileride → kalan kısmi ay da bir birikim dönemi sayılır.
  if (target.getDate() > today.getDate()) {
    months += 1;
  }
  return Math.max(1, months);
}

/** Hedef + türetilmiş ilerleme/durum. today date-only normalize edilir (off-by-one yok). */
export function computeGoalProgress(goal: Goal, today: Date = new Date()): GoalProgress {
  const percent = goal.targetAmount > 0
    ? Math.min((goal.currentAmount / goal.targetAmount) * 100, 100)
    : 0;
  const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);
  const isCompleted = goal.completedAt != null || goal.currentAmount >= goal.targetAmount;

  let daysUntilDeadline: number | null = null;
  if (goal.targetDate) {
    const target = fromISODate(goal.targetDate).getTime();
    const todayMid = fromISODate(toISODate(today)).getTime();
    daysUntilDeadline = Math.round((target - todayMid) / MS_DAY);
  }

  const isUrgent =
    !isCompleted &&
    daysUntilDeadline !== null &&
    daysUntilDeadline > 0 &&
    daysUntilDeadline <= 30 &&
    percent < 50;

  let monthlyNeeded: number | null = null;
  if (
    goal.targetDate &&
    !isCompleted &&
    daysUntilDeadline !== null &&
    daysUntilDeadline > 0 &&
    remaining > 0
  ) {
    monthlyNeeded = remaining / monthsUntil(today, fromISODate(goal.targetDate));
  }

  return { goal, percent, remaining, isCompleted, daysUntilDeadline, isUrgent, monthlyNeeded };
}

/** Hedefin tempo (pace) durumu — bar rengini sürer. 'no-pace': deadline yok ya da çok yeni. */
export type ProgressColorTier = 'on-track' | 'behind' | 'ahead' | 'no-pace';

/**
 * Geçen zamanın beklediği ilerleme ile gerçek ilerlemeyi kıyaslar.
 * Deadline yoksa, henüz kayda değer süre geçmemişse (ilk %5) ya da tamamlanmışsa nötr (no-pace/on-track).
 * Conversion gerektirmez — tek hedefin kendi para biriminde oran karşılaştırması.
 */
export function computeProgressColorTier(goal: Goal, today: Date = new Date()): ProgressColorTier {
  if (goal.completedAt != null) return 'on-track';
  if (!goal.targetDate) return 'no-pace';

  const actualProgress = goal.targetAmount > 0 ? goal.currentAmount / goal.targetAmount : 0;

  const created = new Date(goal.createdAt).getTime();
  const deadline = fromISODate(goal.targetDate).getTime();
  const totalDuration = deadline - created;
  const elapsedDuration = today.getTime() - created;

  if (totalDuration <= 0 || elapsedDuration < 0) return 'no-pace';

  const expectedProgress = Math.min(1, elapsedDuration / totalDuration);

  // İlk dönemde (örn. ilk %5'lik süre) pace yargısı yapma — yanıltıcı kırmızı olmasın.
  if (expectedProgress < 0.05) return 'no-pace';

  return actualProgress >= expectedProgress ? 'on-track' : 'behind';
}

/** Hedef projeksiyonunun baktığı geçmiş pencere (gün). */
export const GOAL_PACE_WINDOW_DAYS = 90;

/**
 * Hedef projeksiyonu: son 90 günün elle yapılan net katkı hızı sürerse hedefe ulaşılacak tarih
 * (YYYY-MM-DD). Başlangıç tutarı (initial) hıza sayılmaz; hedef 14 günden yeniyse, hız sıfır ya
 * da eksiyse veya tarih 50 yıldan uzaksa null (yanıltıcı tahmin gösterilmez).
 */
export function projectGoalDate(p: {
  remaining: number;
  createdAt: string;
  contributions: readonly Pick<GoalContribution, 'amount' | 'kind'>[];
  today?: Date;
}): string | null {
  if (p.remaining <= 0) return null;
  const today = p.today ?? new Date();
  const ageDays = Math.floor((today.getTime() - new Date(p.createdAt).getTime()) / MS_DAY);
  if (!Number.isFinite(ageDays) || ageDays < 14) return null;
  const windowDays = Math.min(GOAL_PACE_WINDOW_DAYS, ageDays);
  const net = p.contributions.filter((c) => c.kind !== 'initial').reduce((s, c) => s + c.amount, 0);
  if (net <= 0) return null;
  const daysToGo = Math.ceil(p.remaining / (net / windowDays));
  if (daysToGo > 365 * 50) return null;
  return toISODate(new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysToGo));
}
