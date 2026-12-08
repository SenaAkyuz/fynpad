import { buildWidgetSnapshot, parseWidgetSnapshot, type WidgetTexts } from '@/lib/widgetData';

const texts: WidgetTexts = {
  signedOutTitle: 'MoneyPad',
  signedOutBody: 'Giriş yap',
  lockedTitle: 'MoneyPad',
  lockedBody: 'Tutarlar gizli',
  premiumTitle: 'MoneyPad',
  premiumBody: 'Widget Premium ile',
  safeTitle: 'Bugün harcayabileceğin',
  spentTitle: 'Bugün harcanan',
  spentDetail: 'Bugün harcanan {{amount}}',
};
const base = {
  signedIn: true,
  lockEnabled: false,
  premium: true,
  todayLeftCents: 12345,
  spentTodayCents: 5000,
  format: (c: number) => `₺${(c / 100).toFixed(2)}`,
  texts,
};

describe('buildWidgetSnapshot', () => {
  it('uygulama kilidi açıkken hiçbir tutar içermez', () => {
    const s = buildWidgetSnapshot({ ...base, lockEnabled: true });
    expect(s).toEqual({ v: 1, state: 'locked', title: 'MoneyPad', body: 'Tutarlar gizli' });
    expect(JSON.stringify(s)).not.toMatch(/₺|123|50/);
  });
  it('Premium yoksa tutar yok; kilit önceliklidir', () => {
    const s = buildWidgetSnapshot({ ...base, premium: false });
    expect(s).toEqual({ v: 1, state: 'premium', title: 'MoneyPad', body: 'Widget Premium ile' });
    expect(buildWidgetSnapshot({ ...base, premium: false, lockEnabled: true }).state).toBe('locked');
    expect(parseWidgetSnapshot(JSON.stringify(s))).toEqual(s);
  });
  it('oturum yoksa tutar yok', () => {
    expect(buildWidgetSnapshot({ ...base, signedIn: false }).state).toBe('signedOut');
  });
  it('harcanabilir + bugünkü harcama; aşımda negative', () => {
    expect(buildWidgetSnapshot(base)).toMatchObject({
      state: 'ready',
      amount: '₺123.45',
      negative: false,
      detail: 'Bugün harcanan ₺50.00',
    });
    expect(buildWidgetSnapshot({ ...base, todayLeftCents: -100 })).toMatchObject({
      negative: true,
    });
  });
  it('bütçe/gelir yoksa yalnızca bugünkü harcama', () => {
    expect(buildWidgetSnapshot({ ...base, todayLeftCents: null })).toMatchObject({
      title: 'Bugün harcanan',
      amount: '₺50.00',
      detail: '',
    });
  });
});

describe('parseWidgetSnapshot', () => {
  it('geçerli özet okunur; bozuk/eski biçim reddedilir', () => {
    const s = buildWidgetSnapshot(base);
    expect(parseWidgetSnapshot(JSON.stringify(s))).toEqual(s);
    expect(parseWidgetSnapshot('{bozuk')).toBeNull();
    expect(parseWidgetSnapshot(JSON.stringify({ v: 2, state: 'ready' }))).toBeNull();
    expect(parseWidgetSnapshot(JSON.stringify({ v: 1, state: 'ready', title: 'x' }))).toBeNull();
    expect(parseWidgetSnapshot(null)).toBeNull();
  });
});
