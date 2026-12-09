import { createElement, type ReactElement } from 'react';
import { Text } from 'react-native';

import { InfoButton } from '@/components/ui/InfoButton';

// react-test-renderer jest-expo ile gelir; tip paketi projede yok → kullanılan kadarını tiple.
type TestNode = { props: Record<string, unknown> };
type TestInstance = TestNode & {
  findAllByType: (type: unknown) => TestNode[];
  find: (pred: (n: TestNode) => boolean) => TestNode;
  findAll: (pred: (n: TestNode) => boolean) => TestNode[];
};
type ReactTestRenderer = { root: TestInstance };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (cb: () => void) => void;
  create: (el: ReactElement, opts?: { createNodeMock: () => unknown }) => ReactTestRenderer;
};

jest.mock('@/theme/useTheme', () => ({
  useTheme: () => ({
    colors: new Proxy({}, { get: () => '#000000' }),
    resolved: 'light',
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { concept?: string }) =>
      key === 'common.infoAbout' ? `Bilgi: ${opts?.concept}` : key,
  }),
}));

// Balonun yeri ikonun ölçüsünden hesaplanır: test ortamında sabit bir konum döndürülür.
const nodeMock = () => ({
  measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(20, 100, 23, 23),
});

/** Etiketli, dokunulabilir buton düğümü (Pressable bileşen türü memo'lu; props ile bulunur). */
const button = (tree: ReactTestRenderer) =>
  tree.root.find(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      String(n.props.accessibilityLabel).startsWith('Bilgi:')
  );

describe('InfoButton', () => {
  function render(): ReactTestRenderer {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        createElement(InfoButton, { title: 'Net varlık', body: 'Varlıklar eksi yükümlülükler.' }),
        { createNodeMock: nodeMock }
      );
    });
    return tree;
  }

  it('kavram adıyla etiketli, en az 44pt dokunma alanlı bir buton', () => {
    const tree = render();
    const btn = button(tree);
    expect(btn.props.accessibilityRole).toBe('button');
    expect(btn.props.accessibilityLabel).toBe('Bilgi: Net varlık');
    const box = 15 + 8;
    expect(box + 2 * (btn.props.hitSlop as number)).toBeGreaterThanOrEqual(44);
  });

  it('açıklama kapalıyken görünmez, dokununca ikonun yanında balonda açılır', () => {
    const tree = render();
    const bodyText = () =>
      tree.root.findAllByType(Text).filter((n) => n.props.children === 'Varlıklar eksi yükümlülükler.');
    expect(bodyText()).toHaveLength(0);
    act(() => {
      (button(tree).props.onPress as () => void)();
    });
    expect(bodyText()).toHaveLength(1);
  });

  it('değer satırları (ör. diğer para birimlerindeki tutarlar) yalnız açılınca, etiketli görünür', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        createElement(InfoButton, {
          title: 'Diğer para birimleri',
          body: 'Toplamlara dahil değil.',
          rows: [{ label: 'USD', value: '$120,00' }],
        }),
        { createNodeMock: nodeMock }
      );
    });
    const row = () => tree.root.findAll((n) => n.props.accessibilityLabel === 'USD: $120,00');
    expect(row()).toHaveLength(0);
    act(() => {
      (button(tree).props.onPress as () => void)();
    });
    expect(row().length).toBeGreaterThan(0);
    expect(button(tree).props.accessibilityState).toEqual({ expanded: true });
  });
});
