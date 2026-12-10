import type { Currency } from '@/types/transaction';

/** borrowed: ben borç aldım (yükümlülük) · lent: ben borç verdim (alacak) */
export type DebtDirection = 'borrowed' | 'lent';

/**
 * Borç / alacak (0019). Gelir/gider DEĞİLDİR; hesap bağlıysa yalnızca o hesabın bakiyesini
 * değiştirir (lent: hesaptan çıkar, borrowed: hesaba girer).
 */
export type Debt = {
  id: string;
  userId: string;
  direction: DebtDirection;
  personName: string;
  amount: number;
  currency: Currency;
  accountId: string | null;
  /** ISO 'YYYY-MM-DD' */
  startDate: string;
  dueDate: string | null;
  note: string | null;
  /** Sunucunun tuttuğu ödeme toplamı (istemcide ödemelerden yeniden hesaplanır). */
  paidAmount: number;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Kısmi/tam ödeme. lent → tahsilat (hesaba girer), borrowed → ödeme (hesaptan çıkar). */
export type DebtPayment = {
  id: string;
  userId: string;
  debtId: string;
  amount: number;
  date: string;
  accountId: string | null;
  note: string | null;
  createdAt: string;
};
