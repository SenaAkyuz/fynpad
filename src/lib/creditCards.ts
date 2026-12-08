import type { DatedFlow } from '@/lib/accounts';
import { fromISODate, toISODate } from '@/lib/format';
import { toCents } from '@/lib/money';
import type { Account } from '@/types/account';

/**
 * Kredi kartı hesapları (saf, kuruş). Kart bakiyesi negatifse borçtur.
 * Çift sayım kuralları:
 *   * İşlenmiş taksitler zaten kart bakiyesinde (borçta); işlenmemiş kalan ayrıca tutulur.
 *     Kullanılabilir limit = limit − borç − işlenmemiş taksit kalanı.
 *   * Kart ödemesi transferdir (gider değil); ekstre kalanını düşürür.
 */

/** Ayın `day`'i (kısa ayda son gün). */
function clampedDate(year: number, month: number, day: number): Date {
  const last = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, last));
}

/** `day` gününe göre `beforeISO`'dan KESİNLİKLE önceki en son tarih. */
export function lastDayBefore(day: number, beforeISO: string): string {
  const b = fromISODate(beforeISO);
  for (let i = 0; i < 3; i += 1) {
    const d = clampedDate(b.getFullYear(), b.getMonth() - i, day);
    const iso = toISODate(d);
    if (iso < beforeISO) return iso;
  }
  return toISODate(clampedDate(b.getFullYear(), b.getMonth() - 3, day));
}

/** `day` gününe göre `afterISO`'dan KESİNLİKLE sonraki ilk tarih. */
export function firstDayAfter(day: number, afterISO: string): string {
  const a = fromISODate(afterISO);
  for (let i = 0; i < 3; i += 1) {
    const iso = toISODate(clampedDate(a.getFullYear(), a.getMonth() + i, day));
    if (iso > afterISO) return iso;
  }
  return toISODate(clampedDate(a.getFullYear(), a.getMonth() + 3, day));
}

export type CardStatement = {
  /** Son kesilen ekstrenin kesim tarihi (bugünden önce). */
  closingDate: string;
  /** Bu ekstrenin son ödeme tarihi (son ödeme günü tanımlı değilse null). */
  dueDate: string | null;
  /** Kesim günündeki borç (≥ 0). Önceki dönemden devreden dahil. */
  statementCents: number;
  /** Kesimden bugüne karta giren (ödeme, iade, gelir). */
  paidSinceCents: number;
  /** Ekstreden ödenmesi kalan (≥ 0). */
  remainingCents: number;
  /** Kesimden bugüne yeni harcamalar (gelecek ekstreye). */
  periodSpendCents: number;
  /** Bir sonraki kesim tarihi. */
  nextClosingDate: string;
};

/**
 * Ekstre: kesim günü tanımlı kartlarda son kesilen dönem. Kesim günü kesimin son günüdür;
 * o günün işlemleri o ekstreye girer, ekstre ertesi gün kesinleşir.
 */
export function cardStatement(
  account: Account,
  flows: readonly DatedFlow[],
  todayISO: string
): CardStatement | null {
  if (account.type !== 'credit_card' || account.statementDay == null) return null;
  const closingDate = lastDayBefore(account.statementDay, todayISO);
  let balanceAtClosing = toCents(account.openingBalance);
  let paidSinceCents = 0;
  let periodSpendCents = 0;
  for (const f of flows) {
    if (f.date <= closingDate) balanceAtClosing += f.cents;
    else if (f.date <= todayISO) {
      if (f.cents > 0) paidSinceCents += f.cents;
      else periodSpendCents += -f.cents;
    }
  }
  const statementCents = Math.max(0, -balanceAtClosing);
  return {
    closingDate,
    dueDate: account.dueDay == null ? null : firstDayAfter(account.dueDay, closingDate),
    statementCents,
    paidSinceCents,
    remainingCents: Math.max(0, statementCents - paidSinceCents),
    periodSpendCents,
    nextClosingDate: firstDayAfter(account.statementDay, closingDate),
  };
}

export type CardLimit = {
  /** Güncel borç (≥ 0, işlenmiş taksitler dahil). */
  debtCents: number;
  /** Fazla ödeme (≥ 0). */
  creditCents: number;
  /** İşlenmemiş taksit kalanı (limitte bloke). */
  installmentCents: number;
  /** Limit tanımlıysa kullanılabilir (≥ 0). */
  availableCents: number | null;
  /** Limit tanımlıysa kullanılan oran 0..1 (aşımda 1). */
  usedRatio: number | null;
  overLimitCents: number;
};

export function cardLimit(
  account: Account,
  balanceCents: number,
  installmentCents: number
): CardLimit {
  const debtCents = balanceCents < 0 ? -balanceCents : 0;
  const creditCents = balanceCents > 0 ? balanceCents : 0;
  const used = debtCents + installmentCents;
  if (account.creditLimit == null) {
    return {
      debtCents,
      creditCents,
      installmentCents,
      availableCents: null,
      usedRatio: null,
      overLimitCents: 0,
    };
  }
  const limit = toCents(account.creditLimit);
  return {
    debtCents,
    creditCents,
    installmentCents,
    availableCents: Math.max(0, limit - used),
    usedRatio: limit > 0 ? Math.min(1, used / limit) : 1,
    overLimitCents: Math.max(0, used - limit),
  };
}

/**
 * Takvim/hatırlatıcı için son ödeme tutarı. Ekstreli kartta: son ekstrenin son ödeme
 * tarihinde ekstre kalanı, sonraki son ödeme(ler)de kalan borcun ekstre dışı kısmı.
 * Ekstresiz kartta (kesim günü yok) eskisi gibi toplam borç.
 */
export function cardDueAmountCents(
  statement: CardStatement | null,
  debtCents: number,
  dueISO: string
): number {
  if (!statement || !statement.dueDate) return debtCents;
  if (dueISO <= statement.dueDate) return statement.remainingCents;
  return Math.max(0, debtCents - statement.remainingCents);
}
