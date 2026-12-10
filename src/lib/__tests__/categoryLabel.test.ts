import { createInstance, type i18n as I18n } from 'i18next';

import { categoryLabel } from '@/lib/categories';
import en from '@/locales/en.json';
import tr from '@/locales/tr.json';

/**
 * Regresyon (A3): kullanıcının kategori adı `t()`'den geçiyordu. "transfer", "import" gibi adlar
 * çeviri dosyasında nesne anahtarına denk gelince ekranda ve CSV/PDF'te i18next'in
 * "key '...' returned an object instead of string." metni çıkıyordu.
 * Test, uygulamadaki gerçek kaynaklar ve yapılandırmayla kurulan bir i18next örneği kullanır.
 */
describe('categoryLabel', () => {
  let i18n: I18n;
  const t = (key: string) => i18n.t(key);

  beforeAll(async () => {
    i18n = createInstance();
    await i18n.init({
      resources: { tr: { translation: tr }, en: { translation: en } },
      lng: 'tr',
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
    });
  });

  it('varsayılan kategorinin i18n anahtarını çevirir (TR ve EN)', async () => {
    const other = { name: 'dashboard.categories.other', isDefault: true };
    await i18n.changeLanguage('tr');
    expect(categoryLabel(other, t)).toBe(tr.dashboard.categories.other);
    await i18n.changeLanguage('en');
    expect(categoryLabel(other, t)).toBe(en.dashboard.categories.other);
    expect(categoryLabel(other, t)).not.toBe('dashboard.categories.other');
  });

  it.each(['transfer', 'import', 'common', 'export', 'settings', 'premium.title'])(
    'i18n anahtarıyla çakışan kullanıcı adını aynen döndürür: %s',
    async (name) => {
      for (const lng of ['tr', 'en']) {
        await i18n.changeLanguage(lng);
        expect(categoryLabel({ name, isDefault: false }, t)).toBe(name);
      }
    }
  );

  it('kullanıcının kategori adı varsayılan anahtar biçiminde olsa bile çevrilmez', () => {
    expect(categoryLabel({ name: 'dashboard.categories.food', isDefault: false }, t)).toBe(
      'dashboard.categories.food'
    );
  });

  it('sıradan kullanıcı adlarını değiştirmez', () => {
    for (const name of ['Ev: kira', 'Dr. Ahmet', '12:30 kahve', 'Kedi maması 🐱', '  boşluklu  ']) {
      expect(categoryLabel({ name, isDefault: false }, t)).toBe(name);
    }
  });

  it('kullanıcı adlarında çeviriciyi hiç çağırmaz', () => {
    const spy = jest.fn((k: string) => `T(${k})`);
    expect(categoryLabel({ name: 'transfer', isDefault: false }, spy)).toBe('transfer');
    expect(spy).not.toHaveBeenCalled();
    expect(categoryLabel({ name: 'dashboard.categories.other', isDefault: true }, spy)).toBe(
      'T(dashboard.categories.other)'
    );
  });

  it('çakışan bir adı t() ile çevirmek hata metni üretir (korunan durumun kanıtı)', async () => {
    await i18n.changeLanguage('tr');
    expect(i18n.t('transfer')).not.toBe('transfer');
  });
});
