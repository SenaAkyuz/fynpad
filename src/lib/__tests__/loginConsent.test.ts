import { readFileSync } from 'fs';
import { join } from 'path';

import en from '@/locales/en.json';
import tr from '@/locales/tr.json';

/**
 * Regresyon (A14): giriş ekranındaki Google/Apple düğmeleri yeni hesap açabildiği hâlde
 * koşul/gizlilik onayı göstermiyordu. Giriş ekranı sosyal düğmelerin altında onay satırını ve
 * /terms, /privacy bağlantılarını göstermeli; metin TR ve EN'de eksiksiz olmalı.
 */
const KEYS = [
  'socialConsentPrefix',
  'socialConsentTerms',
  'socialConsentAnd',
  'socialConsentPrivacy',
  'socialConsentSuffix',
] as const;

describe('giriş ekranı sosyal giriş onay satırı', () => {
  it.each([
    ['tr', tr.auth.login],
    ['en', en.auth.login],
  ])('%s metinleri tam', (_lng, login) => {
    for (const key of KEYS) {
      expect(typeof (login as Record<string, unknown>)[key]).toBe('string');
    }
    expect(login.socialConsentTerms.trim()).not.toBe('');
    expect(login.socialConsentPrivacy.trim()).not.toBe('');
  });

  it('cümleler doğal birleşir', () => {
    const sentence = (l: typeof tr.auth.login) => KEYS.map((k) => l[k]).join('');
    expect(sentence(tr.auth.login)).toBe(
      'Devam ederek Kullanım koşullarını ve Gizlilik politikasını kabul etmiş olursun.'
    );
    expect(sentence(en.auth.login)).toBe(
      'By continuing, you agree to the Terms of Use and Privacy Policy.'
    );
  });

  it('login ekranı onay satırını sosyal düğmelerden sonra ve iki bağlantıyla gösterir', () => {
    const src = readFileSync(join(__dirname, '../../app/(auth)/login.tsx'), 'utf8');
    const apple = src.indexOf('<AppleSignInButton');
    const consent = src.indexOf("t('auth.login.socialConsentPrefix')");
    expect(apple).toBeGreaterThan(-1);
    expect(consent).toBeGreaterThan(apple);
    expect(src).toContain("router.push('/terms')");
    expect(src).toContain("router.push('/privacy')");
  });
});
