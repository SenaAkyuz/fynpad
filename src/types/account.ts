import type { Currency } from '@/types/transaction';

/** DB check ile aynı liste (0017). İleride 'loan' vb. eklenebilir. */
export const ACCOUNT_TYPES = ['cash', 'bank', 'credit_card', 'savings'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Varsayılan hesabın DB'deki adı — render'da t() ile "Ana Hesap" / "Main Account" olur. */
export const DEFAULT_ACCOUNT_NAME_KEY = 'accounts.defaultName';

export type Account = {
  id: string;
  userId: string;
  /** Varsayılan hesapta i18n anahtarı; diğerlerinde kullanıcının yazdığı ad. */
  name: string;
  type: AccountType;
  currency: Currency;
  /** İşaretli başlangıç bakiyesi. Kredi kartında başlangıç borcu NEGATİF. */
  openingBalance: number;
  iconKey: string | null;
  creditLimit: number | null;
  statementDay: number | null;
  dueDay: number | null;
  isDefault: boolean;
  sortOrder: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Hesaplar arası para hareketi. Gelir/gider DEĞİLDİR; raporlara girmez. */
export type Transfer = {
  id: string;
  userId: string;
  fromAccountId: string;
  toAccountId: string;
  /** Gönderen hesabın para biriminde çıkan tutar (pozitif). */
  fromAmount: number;
  /** Alan hesabın para biriminde giren tutar (pozitif). Aynı para biriminde fromAmount'a eşit. */
  toAmount: number;
  /** ISO 'YYYY-MM-DD' */
  date: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};
