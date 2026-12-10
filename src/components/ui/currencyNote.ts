import type { TFunction } from 'i18next';

import { formatAbsoluteDate, formatCurrency } from '@/lib/format';
import type { Locale } from '@/stores/useAppStore';
import type { Currency } from '@/types';

/** Para birimi kapsamının ekrandaki karşılığı: görünür uyarı ya da (i) içinde kısa bilgi. */
export type CurrencyInfo = {
  /** Görünür kalması gereken uyarı (kur alınamadı: çevrilmiş tutarlar eksik/yanlış olabilir). */
  warning?: string;
  /** (i) dokununca açılan bilgi; diğer para birimlerindeki giderler satır satır, eksiksiz. */
  tip?: { title: string; body: string; rows?: { label: string; value: string }[] };
};

/**
 * Para birimi kapsamı notu (DESIGN.md "Metin minimalizmi"): açıklama ekranda satır olarak
 * durmaz; (i) yalnızca gerçekten söylenecek bir şey varken çizilir. Kur hatası uyarı olarak
 * görünür kalır.
 */
export function currencyInfo(p: {
  t: TFunction;
  locale: Locale;
  currency: Currency;
  fx: { approx: boolean; rateDate: string | null; loading: boolean; failed: boolean };
  otherSpend: { currency: Currency; amount: number }[];
}): CurrencyInfo {
  const { t, fx, locale } = p;
  if (fx.approx) {
    if (fx.failed) return { warning: t('currencies.fxFailed') };
    return {
      tip: {
        title: t('currencies.convertedTitle'),
        body:
          fx.loading || !fx.rateDate
            ? t('currencies.fxLoading')
            : t('currencies.approxNote', { date: formatAbsoluteDate(fx.rateDate, locale) }),
      },
    };
  }
  if (p.otherSpend.length === 0) return {};
  return {
    tip: {
      title: t('currencies.otherSpendTitle'),
      body: t('currencies.otherSpendBody', { currency: p.currency }),
      rows: p.otherSpend.map((o) => ({
        label: o.currency,
        value: formatCurrency(o.amount, o.currency, locale),
      })),
    },
  };
}
