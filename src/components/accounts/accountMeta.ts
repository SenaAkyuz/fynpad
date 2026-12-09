import type { IconName } from '@/components/ui/Icon';
import type { ToneName } from '@/theme/tones';
import { DEFAULT_ACCOUNT_NAME_KEY, type Account, type AccountType } from '@/types/account';

/** Tür başına varsayılan ikon (kullanıcı ikon seçmediyse) ve ton: hesap ikonları nötr karo + mürekkep. */
export const ACCOUNT_TYPE_META: Record<AccountType, { icon: IconName; tone: ToneName }> = {
  cash: { icon: 'wallet', tone: 'neutral' },
  bank: { icon: 'landmark', tone: 'neutral' },
  credit_card: { icon: 'credit-card', tone: 'neutral' },
  savings: { icon: 'piggy-bank', tone: 'neutral' },
};

/** Hesap düzenleme ekranında seçilebilen ikonlar. */
export const ACCOUNT_ICONS: IconName[] = [
  'wallet',
  'landmark',
  'credit-card',
  'piggy-bank',
  'briefcase',
  'dollar-sign',
  'home',
  'shield',
  'star',
  'gift',
  'plane',
  'smartphone',
];

export function accountIcon(account: Pick<Account, 'type' | 'iconKey'>): IconName {
  return (account.iconKey as IconName | null) ?? ACCOUNT_TYPE_META[account.type].icon;
}

export function accountTone(account: Pick<Account, 'type'>): ToneName {
  return ACCOUNT_TYPE_META[account.type].tone;
}

/**
 * Varsayılan hesabın adı i18n anahtarıdır ("Ana Hesap" / "Main Account"). Her para biriminin kendi
 * ana hesabı olduğu için para birimi de eklenir ("Ana Hesap · USD"); aynı adlı hesaplar ayırt edilir.
 */
export function accountName(
  account: Pick<Account, 'name'> & { currency?: Account['currency'] },
  t: (key: string) => string
): string {
  if (account.name !== DEFAULT_ACCOUNT_NAME_KEY) return account.name;
  const base = t(DEFAULT_ACCOUNT_NAME_KEY);
  return account.currency ? `${base} · ${account.currency}` : base;
}
