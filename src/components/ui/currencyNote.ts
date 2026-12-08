import type { TFunction } from 'i18next';

import { formatAbsoluteDate, formatCurrency } from '@/lib/format';
import type { Locale } from '@/stores/useAppStore';
import type { Currency } from '@/types';

/**
 * Özet kartlarının altındaki tek satırlık para birimi notu:
 *  - "Tümü" (dönüştürülmüş): "≈ ECB kuru · 5 Ara 2026" (yükleniyor / alınamadı durumlarıyla).
 *  - Tek para birimi + başka para birimlerinde gider varsa: "Ayrıca: 120 $ · 30 €".
 */
export function currencyNote(p: {
  t: TFunction;
  locale: Locale;
  fx: { approx: boolean; rateDate: string | null; loading: boolean; failed: boolean };
  otherSpend: { currency: Currency; amount: number }[];
}): string | undefined {
  const { t, fx, locale } = p;
  if (fx.approx) {
    if (fx.failed) return t('currencies.fxFailed');
    if (fx.loading || !fx.rateDate) return t('currencies.fxLoading');
    return t('currencies.approxNote', { date: formatAbsoluteDate(fx.rateDate, locale) });
  }
  if (p.otherSpend.length === 0) return undefined;
  const list = p.otherSpend
    .slice(0, 3)
    .map((o) => formatCurrency(o.amount, o.currency, locale))
    .join(' · ');
  return t('currencies.otherSpend', { list });
}
