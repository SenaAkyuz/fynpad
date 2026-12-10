import { allowNavigation, NAV_GUARD_MS } from '@/lib/navigation';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));

describe('allowNavigation (çift dokunuş koruması)', () => {
  it('ilk açılışa izin verir', () => {
    expect(allowNavigation(10_000, 0)).toBe(true);
  });

  it('koruma süresi içindeki ikinci açılışı engeller', () => {
    expect(allowNavigation(1_000 + NAV_GUARD_MS - 1, 1_000)).toBe(false);
  });

  it('koruma süresi dolunca yeniden izin verir', () => {
    expect(allowNavigation(1_000 + NAV_GUARD_MS, 1_000)).toBe(true);
  });
});
