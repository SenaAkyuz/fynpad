import type { IconName } from '@/components/ui/Icon';
import type { ToneName } from '@/theme/tones';
import { DEFAULT_ACCOUNT_NAME_KEY, type Account, type AccountType } from '@/types/account';

/** Tür başına varsayılan ikon ve ton (kullanıcı ikon seçmediyse). */
export const ACCOUNT_TYPE_META: Record<AccountType, { icon: IconName; tone: ToneName }> = {
  cash: { icon: 'wallet', tone: 'lime' },
  bank: { icon: 'landmark', tone: 'sky' },
  credit_card: { icon: 'credit-card', tone: 'violet' },
  savings: { icon: 'piggy-bank', tone: 'green' },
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

/** Varsayılan hesabın adı i18n anahtarıdır ("Ana Hesap" / "Main Account"). */
export function accountName(account: Pick<Account, 'name'>, t: (key: string) => string): string {
  return account.name === DEFAULT_ACCOUNT_NAME_KEY ? t(DEFAULT_ACCOUNT_NAME_KEY) : account.name;
}
