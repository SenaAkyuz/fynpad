import type { TFunction } from 'i18next';

import { currencyInfo } from '@/components/ui/currencyNote';

const t = ((key: string, opts?: Record<string, unknown>) =>
  opts ? `${key}:${JSON.stringify(opts)}` : key) as unknown as TFunction;

const fx = { approx: false, rateDate: null, loading: false, failed: false };

describe('currencyInfo', () => {
  it('dışarıda kalan gider yoksa hiçbir şey çizilmez', () => {
    expect(currencyInfo({ t, locale: 'tr', currency: 'TRY', fx, otherSpend: [] })).toEqual({});
  });

  it('diğer para birimlerindeki giderlerin tamamı (i) içinde satır satır', () => {
    const info = currencyInfo({
      t,
      locale: 'en',
      currency: 'TRY',
      fx,
      otherSpend: [
        { currency: 'USD', amount: 120 },
        { currency: 'EUR', amount: 30 },
        { currency: 'GBP', amount: 10 },
        { currency: 'JPY', amount: 500 },
      ],
    });
    expect(info.warning).toBeUndefined();
    expect(info.tip?.title).toBe('currencies.otherSpendTitle');
    expect(info.tip?.rows?.map((r) => r.label)).toEqual(['USD', 'EUR', 'GBP', 'JPY']);
    expect(info.tip?.rows?.[0].value).toContain('120');
  });

  it('kur alınamadıysa görünür uyarı kalır, (i) yok', () => {
    const info = currencyInfo({
      t,
      locale: 'tr',
      currency: 'TRY',
      fx: { ...fx, approx: true, failed: true },
      otherSpend: [],
    });
    expect(info).toEqual({ warning: 'currencies.fxFailed' });
  });

  it('kurla çevrilmiş toplamda açıklama (i) içinde', () => {
    const info = currencyInfo({
      t,
      locale: 'tr',
      currency: 'TRY',
      fx: { ...fx, approx: true, rateDate: '2026-12-08' },
      otherSpend: [],
    });
    expect(info.warning).toBeUndefined();
    expect(info.tip?.title).toBe('currencies.convertedTitle');
    expect(info.tip?.body).toContain('currencies.approxNote');
  });
});
