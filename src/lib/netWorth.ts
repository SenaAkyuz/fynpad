import type { DatedFlow } from '@/lib/accounts';
import { debtRemainingCents, paidByDebt } from '@/lib/debts';
import { toISODate } from '@/lib/format';
import { unpostedRemainingCents } from '@/lib/installments';
import { convert, type FxRates } from '@/lib/fx';
import { fromCents, toCents } from '@/lib/money';
import type { Account } from '@/types/account';
import type { Debt, DebtPayment } from '@/types/debt';
import type { InstallmentPlan } from '@/types/installment';
import type { Currency, Transaction } from '@/types/transaction';

/**
 * Net varlık (saf, kuruş, para birimi başına — para birimleri asla toplanmaz).
 *   Varlık     = artı bakiyeli hesaplar + açık alacaklar
 *   Yükümlülük = eksi bakiyeli hesaplar (kart borcu, eksiye düşmüş hesap) + işlenmemiş taksit
 *                kalanı + açık borçlar
 * Çift sayım yok: işlenmiş taksit kart bakiyesinde, kalanı ayrı; bağlı borç kaydı hesabı
 * değiştirirken alacak/borcu da ters yönde değiştirir (net etkisi sıfır). Hedefler eklenmez
 * (hedef parası zaten hesaplarda). Arşivli hesaplar hesaplar ekranındaki gibi hariç.
 */

export type NetWorthLine = {
  currency: Currency;
  /** Artı bakiyeli hesaplar. */
  accountAssetsCents: number;
  receivableCents: number;
  /** Eksi bakiyeli hesapların borcu (pozitif). */
  accountDebtCents: number;
  installmentCents: number;
  payableCents: number;
  assetsCents: number;
  liabilitiesCents: number;
  netCents: number;
};

export type NetWorthInput = {
  accounts: readonly Account[];
  /** accountFlowsById çıktısı (başlangıç bakiyesi hariç tarihli hareketler). */
  flows: ReadonlyMap<string, readonly DatedFlow[]>;
  plans: readonly InstallmentPlan[];
  /** Taksit işlemleri (geçmişte işlenen tutarı bulmak için). */
  transactions: readonly Transaction[];
  debts: readonly Debt[];
  payments: readonly DebtPayment[];
};

/**
 * Hesabın açılış günü: oluşturulma günü ile ilk hareketin erkeni. 0017 öncesi işlemler
 * sonradan oluşturulan varsayılan hesaba bağlandığından ilk hareket daha eski olabilir.
 */
export function accountOpenDate(account: Account, flows: readonly DatedFlow[]): string {
  let open = toISODate(new Date(account.createdAt));
  for (const f of flows) if (f.date < open) open = f.date;
  return open;
}

/** Plan, `asOfISO` gününde karta henüz yansımamış kalan. */
function installmentRemainingAt(
  plan: InstallmentPlan,
  postedByPlan: ReadonlyMap<string, number>,
  asOfISO: string
): number {
  if (plan.purchaseDate > asOfISO) return 0;
  if (plan.status === 'cancelled' && plan.endedOn && plan.endedOn <= asOfISO) return 0;
  return Math.max(
    0,
    toCents(plan.totalAmount) - toCents(plan.refundedAmount) - (postedByPlan.get(plan.id) ?? 0)
  );
}

/**
 * `asOfISO` verilmezse güncel durum (hesaplar ekranındaki bakiyelerle aynı, sunucunun tuttuğu
 * işlenmiş tutarlarla). Verilirse o günün sonundaki durum: açılış tarihinden önceki hesaplar,
 * o güne kadarki hareketler/ödemeler.
 */
export function computeNetWorth(input: NetWorthInput, asOfISO?: string): NetWorthLine[] {
  const map = new Map<Currency, NetWorthLine>();
  const line = (currency: Currency) => {
    let l = map.get(currency);
    if (!l) {
      l = {
        currency,
        accountAssetsCents: 0,
        receivableCents: 0,
        accountDebtCents: 0,
        installmentCents: 0,
        payableCents: 0,
        assetsCents: 0,
        liabilitiesCents: 0,
        netCents: 0,
      };
      map.set(currency, l);
    }
    return l;
  };

  for (const a of input.accounts) {
    if (a.archivedAt) continue;
    const flows = input.flows.get(a.id) ?? [];
    if (asOfISO && accountOpenDate(a, flows) > asOfISO) continue;
    let bal = toCents(a.openingBalance);
    for (const f of flows) if (!asOfISO || f.date <= asOfISO) bal += f.cents;
    const l = line(a.currency);
    if (bal >= 0) l.accountAssetsCents += bal;
    else l.accountDebtCents += -bal;
  }

  let postedByPlan: Map<string, number> | null = null;
  if (asOfISO) {
    postedByPlan = new Map();
    for (const tx of input.transactions) {
      if (!tx.installmentPlanId || tx.date > asOfISO) continue;
      postedByPlan.set(
        tx.installmentPlanId,
        (postedByPlan.get(tx.installmentPlanId) ?? 0) + toCents(tx.amount)
      );
    }
  }
  const archived = new Set(input.accounts.filter((a) => a.archivedAt).map((a) => a.id));
  for (const p of input.plans) {
    if (archived.has(p.accountId)) continue;
    const c = postedByPlan
      ? installmentRemainingAt(p, postedByPlan, asOfISO as string)
      : unpostedRemainingCents(p);
    if (c > 0) line(p.currency).installmentCents += c;
  }

  const paid = paidByDebt(input.payments, asOfISO);
  for (const d of input.debts) {
    const c = debtRemainingCents(d, paid, asOfISO);
    if (c === 0) continue;
    if (d.direction === 'lent') line(d.currency).receivableCents += c;
    else line(d.currency).payableCents += c;
  }

  return Array.from(map.values()).map((l) => {
    const assetsCents = l.accountAssetsCents + l.receivableCents;
    const liabilitiesCents = l.accountDebtCents + l.installmentCents + l.payableCents;
    return { ...l, assetsCents, liabilitiesCents, netCents: assetsCents - liabilitiesCents };
  });
}

export type NetWorthPoint = { date: string; netCents: number };

/**
 * Bir para biriminin son `months` ay sonu net değeri; son nokta güncel durum.
 * Geçmiş noktalar hareketlerden yeniden hesaplanır (snapshot yok; düzeltmeler geçmişe yansır).
 */
export function netWorthHistory(
  input: NetWorthInput,
  currency: Currency,
  months = 6,
  today: Date = new Date()
): NetWorthPoint[] {
  const out: NetWorthPoint[] = [];
  for (let i = months - 1; i >= 1; i -= 1) {
    const end = toISODate(new Date(today.getFullYear(), today.getMonth() - i + 1, 0));
    const l = computeNetWorth(input, end).find((x) => x.currency === currency);
    out.push({ date: end, netCents: l?.netCents ?? 0 });
  }
  const now = computeNetWorth(input).find((x) => x.currency === currency);
  out.push({ date: toISODate(today), netCents: now?.netCents ?? 0 });
  return out;
}

/**
 * Tüm para birimlerinin tek para biriminde yaklaşık toplamı (güncel ECB kuruyla). Her kalem
 * ayrı ayrı çevrilir ve kuruşa yuvarlanır; kuru olmayan para birimi atlanıp `missing`te bildirilir.
 * Saklanan veriler değişmez; yalnızca gösterim içindir.
 */
export function combineNetWorth(
  lines: readonly NetWorthLine[],
  target: Currency,
  fx: FxRates | null | undefined
): { line: NetWorthLine; missing: Currency[] } {
  const keys = [
    'accountAssetsCents',
    'receivableCents',
    'accountDebtCents',
    'installmentCents',
    'payableCents',
  ] as const;
  const out: NetWorthLine = {
    currency: target,
    accountAssetsCents: 0,
    receivableCents: 0,
    accountDebtCents: 0,
    installmentCents: 0,
    payableCents: 0,
    assetsCents: 0,
    liabilitiesCents: 0,
    netCents: 0,
  };
  const missing: Currency[] = [];
  for (const l of lines) {
    if (l.currency !== target && convert(1, l.currency, target, fx) == null) {
      missing.push(l.currency);
      continue;
    }
    for (const k of keys) {
      out[k] += toCents(convert(fromCents(l[k]), l.currency, target, fx) ?? 0);
    }
  }
  out.assetsCents = out.accountAssetsCents + out.receivableCents;
  out.liabilitiesCents = out.accountDebtCents + out.installmentCents + out.payableCents;
  out.netCents = out.assetsCents - out.liabilitiesCents;
  return { line: out, missing };
}

/** Para birimi geçmişlerini güncel kurla tek seride toplar (ay sonları aynı olmalı). */
export function combineHistory(
  series: readonly { currency: Currency; points: readonly NetWorthPoint[] }[],
  target: Currency,
  fx: FxRates | null | undefined
): NetWorthPoint[] {
  const byDate = new Map<string, number>();
  for (const s of series) {
    for (const p of s.points) {
      const v = convert(fromCents(p.netCents), s.currency, target, fx);
      if (v == null) continue;
      byDate.set(p.date, (byDate.get(p.date) ?? 0) + toCents(v));
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, netCents]) => ({ date, netCents }));
}
