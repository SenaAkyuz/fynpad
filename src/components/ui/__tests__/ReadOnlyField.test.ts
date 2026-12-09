import { readFileSync } from 'fs';
import { join } from 'path';
import { createElement, type ReactElement } from 'react';
import { Text, TextInput } from 'react-native';

import { ReadOnlyField } from '@/components/ui/ReadOnlyField';

// react-test-renderer jest-expo ile gelir; tip paketi projede yok → kullanılan kadarını tiple.
type TestNode = { props: Record<string, unknown> };
type TestInstance = TestNode & {
  findAllByType: (type: unknown) => TestNode[];
  find: (pred: (n: TestNode) => boolean) => TestNode;
};
type ReactTestRenderer = { root: TestInstance };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (cb: () => void) => void;
  create: (el: ReactElement) => ReactTestRenderer;
};

jest.mock('@/theme/useTheme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: () => '#000000' }),
    resolved: 'light',
  }),
}));

/**
 * Regresyon (A1): Google kullanıcısı profil e-postasına dokununca mail uygulaması açılıyordu.
 * Kök neden: e-posta `editable={false}` bir TextInput (Android EditText) içindeydi; EditText
 * seçilebilir kalıyor ve TextClassifier "E-posta" eylemi öneriyordu.
 */
describe('ReadOnlyField', () => {
  function render(): ReactTestRenderer {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        createElement(ReadOnlyField, {
          label: 'E-posta',
          value: 'kisi@gmail.com',
          hint: 'E-posta değiştirilemez',
        })
      );
    });
    return tree;
  }

  it('değeri native giriş alanı olmadan, seçilemez ve veri algılamasız metin olarak gösterir', () => {
    const tree = render();
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);

    const value = tree.root
      .findAllByType(Text)
      .find((n) => n.props.children === 'kisi@gmail.com');
    expect(value).toBeDefined();
    expect(value!.props.selectable).toBe(false);
    expect(value!.props.dataDetectorType).toBe('none');
  });

  it('ekran okuyucuya etiket ve değeri tek öğe olarak, ipucunu hint olarak verir', () => {
    const tree = render();
    const group = tree.root.find(
      (n) => n.props.accessible === true && !!n.props.accessibilityLabel
    );
    expect(group.props.accessibilityLabel).toBe('E-posta, kisi@gmail.com');
    expect(group.props.accessibilityHint).toBe('E-posta değiştirilemez');
  });
});

describe('profile-edit e-posta alanı', () => {
  it('e-postayı salt okunur TextInput ile değil ReadOnlyField ile gösterir', () => {
    const src = readFileSync(join(__dirname, '../../../app/profile-edit.tsx'), 'utf8');
    expect(src).not.toMatch(/editable=\{false\}/);
    expect(src).toMatch(/<ReadOnlyField[\s\S]*?value=\{email\}/);
  });
});
