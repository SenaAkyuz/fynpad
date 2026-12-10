import { shouldOfferSetup } from '@/lib/setup';

jest.mock('@/lib/storage', () => ({ storage: { getItem: jest.fn(), setItem: jest.fn() } }));
jest.mock('@/hooks/useMainCurrency', () => ({
  isFreshProfile: (createdAt: string | null | undefined, now = Date.now()) =>
    !!createdAt && now - Date.parse(createdAt) < 24 * 60 * 60 * 1000,
}));

const NOW = Date.parse('2026-12-10T12:00:00Z');

describe('shouldOfferSetup', () => {
  it('yeni kayıt, işlem yok, daha önce gösterilmedi → önerilir', () => {
    expect(
      shouldOfferSetup({ profileCreatedAt: '2026-12-10T08:00:00Z', transactionCount: 0, alreadyDone: false, now: NOW })
    ).toBe(true);
  });

  it('eski kullanıcı hiçbir zaman görmez', () => {
    expect(
      shouldOfferSetup({ profileCreatedAt: '2026-07-01T08:00:00Z', transactionCount: 0, alreadyDone: false, now: NOW })
    ).toBe(false);
    expect(shouldOfferSetup({ profileCreatedAt: null, transactionCount: 0, alreadyDone: false, now: NOW })).toBe(false);
  });

  it('işlemi olan ya da kurulumu görmüş kullanıcıya önerilmez', () => {
    expect(
      shouldOfferSetup({ profileCreatedAt: '2026-12-10T08:00:00Z', transactionCount: 1, alreadyDone: false, now: NOW })
    ).toBe(false);
    expect(
      shouldOfferSetup({ profileCreatedAt: '2026-12-10T08:00:00Z', transactionCount: 0, alreadyDone: true, now: NOW })
    ).toBe(false);
  });
});
