import type { Currency } from '@/types/transaction';

/** active: taksitler sürüyor · completed: son taksit işlendi · closed: erken kapatıldı / tamamı iade · cancelled: iptal */
export type InstallmentStatus = 'active' | 'completed' | 'closed' | 'cancelled';

/**
 * Kredi kartı taksit planı (0019). Vadesi gelen taksitleri sunucu normal gider işlemi olarak
 * yazar; gelecek taksitler yalnızca planlı öğedir (çift sayım yok).
 */
export type InstallmentPlan = {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string;
  currency: Currency;
  totalAmount: number;
  installmentCount: number;
  /** ISO 'YYYY-MM-DD' — 1. taksit günü; sonrakiler her ay aynı gün. */
  purchaseDate: string;
  note: string | null;
  status: InstallmentStatus;
  /** Sunucunun yazdığı taksit sayısı. */
  generatedCount: number;
  /** İşlenen (karta yansıyan) toplam. */
  postedAmount: number;
  /** Kısmi iade toplamı (henüz işlenmemiş kalandan düşülür). */
  refundedAmount: number;
  endedOn: string | null;
  createdAt: string;
  updatedAt: string;
};
