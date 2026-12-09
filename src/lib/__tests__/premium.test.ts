import { formatAllowed } from '@/lib/adPolicy';
import { canUse, PREMIUM_FEATURES } from '@/lib/entitlements';
import {
  isPremiumActive,
  isServerPremiumActive,
  periodOf,
  snapshotFromCustomerInfo,
  trialDaysOf,
  type PremiumSnapshot,
} from '@/lib/premium';

const NOW = Date.UTC(2026, 11, 8);
const snap = (over: Partial<PremiumSnapshot> = {}): PremiumSnapshot => ({
  userId: 'u1',
  active: true,
  expiresAt: NOW + 86_400_000,
  willRenew: true,
  periodType: 'NORMAL',
  store: 'PLAY_STORE',
  productId: 'moneypad_premium_yearly',
  managementURL: null,
  checkedAt: NOW,
  ...over,
});

describe('isPremiumActive', () => {
  it('etkin, süresi dolmamış, aynı kullanıcı', () => {
    expect(isPremiumActive(snap(), 'u1', NOW)).toBe(true);
  });
  it('başka kullanıcının önbelleği, süresi geçmiş ya da çok eski önbellek Premium saymaz', () => {
    expect(isPremiumActive(snap(), 'u2', NOW)).toBe(false);
    expect(isPremiumActive(snap({ expiresAt: NOW - 1 }), 'u1', NOW)).toBe(false);
    expect(
      isPremiumActive(snap({ checkedAt: NOW - 15 * 86_400_000, expiresAt: null }), 'u1', NOW)
    ).toBe(false);
    expect(isPremiumActive(snap({ active: false }), 'u1', NOW)).toBe(false);
    expect(isPremiumActive(null, 'u1', NOW)).toBe(false);
  });
});

describe('snapshotFromCustomerInfo', () => {
  it('premium entitlement okunur; yoksa pasif', () => {
    const s = snapshotFromCustomerInfo(
      {
        entitlements: {
          active: {
            premium: {
              expirationDateMillis: NOW + 5,
              willRenew: false,
              periodType: 'TRIAL',
              store: 'APP_STORE',
              productIdentifier: 'yearly',
            },
          },
        },
        managementURL: 'https://apps.apple.com/account/subscriptions',
      },
      'u1',
      NOW
    );
    expect(s).toMatchObject({
      active: true,
      periodType: 'TRIAL',
      willRenew: false,
      productId: 'yearly',
    });
    expect(
      snapshotFromCustomerInfo({ entitlements: { active: {} }, managementURL: null }, 'u1', NOW)
        .active
    ).toBe(false);
  });
});

describe('deneme ve dönem', () => {
  it('iOS ücretsiz intro ve Android freePhase gün sayısı', () => {
    expect(
      trialDaysOf({ introPrice: { price: 0, periodUnit: 'DAY', periodNumberOfUnits: 7 } })
    ).toBe(7);
    expect(
      trialDaysOf({ introPrice: { price: 0, periodUnit: 'WEEK', periodNumberOfUnits: 1 } })
    ).toBe(7);
    expect(trialDaysOf({ freePhaseIso: 'P7D' })).toBe(7);
    // Ücretli giriş fiyatı ücretsiz deneme değildir.
    expect(
      trialDaysOf({ introPrice: { price: 0.99, periodUnit: 'MONTH', periodNumberOfUnits: 1 } })
    ).toBeNull();
    expect(trialDaysOf({})).toBeNull();
  });
  it('dönem', () => {
    expect(periodOf('P1Y')).toBe('year');
    expect(periodOf('P1M')).toBe('month');
    expect(periodOf('P1W')).toBeNull();
  });
});

describe('reklam düzeni', () => {
  it('Premium: hiçbir reklam yok', () => {
    for (const f of ['banner', 'interstitial', 'appOpen', 'rewarded'] as const) {
      expect(formatAllowed(f, 'android', true)).toBe(false);
    }
  });
  it('iOS: geçiş ve açılış kapalı; Android: açılış kapalı, geçiş açık; ödüllü isteğe bağlı', () => {
    expect(formatAllowed('interstitial', 'ios', false)).toBe(false);
    expect(formatAllowed('appOpen', 'ios', false)).toBe(false);
    expect(formatAllowed('appOpen', 'android', false)).toBe(false);
    expect(formatAllowed('interstitial', 'android', false)).toBe(true);
    expect(formatAllowed('rewarded', 'ios', false)).toBe(true);
    expect(formatAllowed('banner', 'ios', false)).toBe(true);
  });
});

describe('özellik katmanları', () => {
  it('temel finans araçları ve yazarak ekleme ücretsiz', () => {
    for (const f of [
      'finance.installments',
      'finance.debts',
      'cards.statements',
      'capture.text',
      'planning.safeToSpend',
    ] as const) {
      expect(canUse(f, false)).toBe(true);
    }
  });
  it('Premium araçları abonelik ister', () => {
    expect(PREMIUM_FEATURES).toHaveLength(9);
    for (const f of PREMIUM_FEATURES) {
      expect(canUse(f, false)).toBe(false);
      expect(canUse(f, true)).toBe(true);
    }
  });
});

describe('isServerPremiumActive', () => {
  const now = Date.parse('2026-12-09T12:00:00Z');
  it('aktif ve süresi dolmamış kayıt Premium sayar', () => {
    expect(isServerPremiumActive({ userId: 'u1', active: true, expiresAt: now + 1000 }, 'u1', now)).toBe(true);
    expect(isServerPremiumActive({ userId: 'u1', active: true, expiresAt: null }, 'u1', now)).toBe(true);
  });
  it('süresi geçmiş, pasif, başka kullanıcıya ait veya boş kayıt Premium saymaz', () => {
    expect(isServerPremiumActive({ userId: 'u1', active: true, expiresAt: now }, 'u1', now)).toBe(false);
    expect(isServerPremiumActive({ userId: 'u1', active: false, expiresAt: null }, 'u1', now)).toBe(false);
    expect(isServerPremiumActive({ userId: 'u2', active: true, expiresAt: null }, 'u1', now)).toBe(false);
    expect(isServerPremiumActive(null, 'u1', now)).toBe(false);
    expect(isServerPremiumActive({ userId: 'u1', active: true, expiresAt: null }, null, now)).toBe(false);
  });
});
