import {
  CATEGORY_HUES,
  CATEGORY_HUE_SWATCHES,
  categoryHue,
  chartColor,
  getTone,
  hueNameForColor,
} from '@/theme/tones';

describe('categoryHue', () => {
  it('varsayılan kategorileri anahtarlarına göre anlamlı hue ile eşler', () => {
    const def = (name: string, color: string, icon?: string) =>
      categoryHue(color, { dark: false, isDefault: true, name, icon }).name;
    expect(def('dashboard.categories.salary', '#006c49')).toBe('sage');
    expect(def('dashboard.categories.freelance', '#0d8569')).toBe('sage');
    expect(def('dashboard.categories.groceries', '#b90538')).toBe('olive');
    expect(def('dashboard.categories.rent', '#7c2d12')).toBe('stone');
    expect(def('dashboard.categories.transport', '#1d4ed8')).toBe('slate');
    expect(def('dashboard.categories.food', '#dc2626')).toBe('ochre');
    expect(def('dashboard.categories.subscriptions', '#6b38d4')).toBe('mauve');
    expect(def('dashboard.categories.other', '#494454')).toBe('stone');
    // Anahtar tanınmazsa seed ikonu kullanılır.
    expect(def('unknown.key', '#dc2626', 'shopping-bag')).toBe('olive');
  });

  it('kullanıcı kategorisinde anahtar eşlemesi uygulanmaz, saklı hex kullanılır', () => {
    expect(
      categoryHue('#1d4ed8', { dark: false, isDefault: false, name: 'dashboard.categories.food' }).name
    ).toBe('slate');
  });

  it('saklı hex en yakın hue açısına eşlenir', () => {
    expect(hueNameForColor('#dc2626')).toBe('clay'); // kırmızı
    expect(hueNameForColor('#1d4ed8')).toBe('slate'); // mavi
    expect(hueNameForColor('#9333ea')).toBe('mauve'); // mor
    expect(hueNameForColor('#16a34a')).toBe('sage'); // yeşil
    expect(hueNameForColor('#C9F24A')).toBe('olive'); // lime
    expect(hueNameForColor('#d97706')).toBe('ochre'); // amber
    expect(hueNameForColor('#0d8569')).toBe('sage');
  });

  it('paletin kendi hex değerleri (açık ve koyu) aynı hue ya geri döner', () => {
    for (const [name, h] of Object.entries(CATEGORY_HUES)) {
      expect(hueNameForColor(h.light)).toBe(name);
      expect(hueNameForColor(h.dark)).toBe(name);
      expect(hueNameForColor(h.light.toLowerCase())).toBe(name);
    }
    expect(CATEGORY_HUE_SWATCHES.map((s) => s.name)).toEqual([
      'olive',
      'sage',
      'slate',
      'mauve',
      'ochre',
      'clay',
      'stone',
    ]);
  });

  it('gri / düşük doygunluk → stone', () => {
    expect(hueNameForColor('#17181B')).toBe('stone');
    expect(hueNameForColor('#686B73')).toBe('stone');
    expect(hueNameForColor('#9A9DA5')).toBe('stone');
    expect(hueNameForColor('#494454')).toBe('stone');
    expect(hueNameForColor('#fff')).toBe('stone');
  });

  it('geçersiz / boş renk → stone', () => {
    expect(hueNameForColor(null)).toBe('stone');
    expect(hueNameForColor(undefined)).toBe('stone');
    expect(hueNameForColor('')).toBe('stone');
    expect(hueNameForColor('red')).toBe('stone');
    expect(hueNameForColor('#12345')).toBe('stone');
  });

  it('zemin nötr karo, glif temaya göre hue rengi', () => {
    expect(categoryHue('#dc2626', { dark: false })).toEqual({
      name: 'clay',
      glyph: '#9A5A42',
      bg: '#EDEEF0',
    });
    expect(categoryHue('#dc2626', { dark: true })).toEqual({
      name: 'clay',
      glyph: '#DA957C',
      bg: '#2B2D32',
    });
  });
});

describe('getTone / chartColor (geriye uyum)', () => {
  it('lime dolu, sky artık nötr, green/coral anlamlı metin rengi', () => {
    expect(getTone('lime', false).bg).toBe('#C9F24A');
    expect(getTone('sky', false).bg).toBe('#EDEEF0');
    expect(getTone('sky', true).bg).toBe('#2B2D32');
    expect(getTone('green', false).fg).toBe('#1E8A4C');
    expect(getTone('coral', false).fg).toBe('#C93A30');
  });

  it('chartColor sırası değişmedi', () => {
    expect(chartColor(0, false)).toBe('#17181B');
    expect(chartColor(1, false)).toBe('#C9F24A');
    expect(chartColor(0, true)).toBe('#F2F3F5');
    expect(chartColor(9, false)).toBe('#C9F24A');
  });
});
