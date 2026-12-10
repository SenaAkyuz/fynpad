import { readFileSync } from 'fs';
import { join } from 'path';
import { createElement, type ReactElement } from 'react';
import { Alert } from 'react-native';

import { CategoryPicker } from '@/components/quick-add/CategoryPicker';
import { MotionPressable } from '@/components/ui/MotionPressable';
import type { Category } from '@/types';

// react-test-renderer jest-expo ile gelir; tip paketi projede yok → kullanılan kadarını tiple.
type TestNode = { type: unknown; props: Record<string, unknown> };
type ReactTestRenderer = { root: { findAll: (pred: (n: TestNode) => boolean) => TestNode[] } };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer') as {
  act: (cb: () => void) => void;
  create: (el: ReactElement) => ReactTestRenderer;
};

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('@/theme/useTheme', () => ({
  useTheme: () => ({ colors: new Proxy({}, { get: () => '#000000' }), resolved: 'light' }),
}));
jest.mock('@/components/ui/Icon', () => ({ Icon: () => null }));

function cat(over: Partial<Category>): Category {
  return {
    id: 'id',
    userId: 'u',
    name: 'name',
    icon: 'tag',
    color: '#000',
    kind: 'expense',
    isDefault: false,
    sortOrder: 1,
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}

const custom = cat({ id: 'c1', name: 'Kedi' });
const builtin = cat({ id: 'd1', name: 'dashboard.categories.food', isDefault: true });

/**
 * Regresyon (A16): Hızlı Ekle ızgarasında kategoriye uzun basmak silme akışını açıyordu (işlemler
 * "Diğer"e taşınıyordu). Artık uzun basış yalnızca düzenleme sheet'ini açar; ızgara silmez.
 */
describe('CategoryPicker uzun basış', () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  afterEach(() => alertSpy.mockClear());

  function cells(onEditPress?: (c: Category) => void): TestNode[] {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        createElement(CategoryPicker, {
          categories: [builtin, custom],
          kind: 'expense',
          value: '',
          onChange: jest.fn(),
          onAddPress: jest.fn(),
          onEditPress,
        })
      );
    });
    // Kategori hücreleri: seçili durumu taşıyan MotionPressable'lar ("+" hücresinde yok). İç
    // katmanlar (Animated/Pressable) aynı prop'ları taşıdığı için yalnız dış bileşen sayılır.
    const found = tree.root.findAll(
      (n) =>
        n.type === MotionPressable &&
        n.props.accessibilityState !== undefined &&
        typeof n.props.onPress === 'function'
    );
    expect(found).toHaveLength(2);
    return found;
  }

  it('kullanıcı kategorisinde düzenlemeyi açar, silme onayı/silme yok', () => {
    const onEditPress = jest.fn();
    const [, customCell] = cells(onEditPress);
    act(() => (customCell.props.onLongPress as () => void)());
    expect(onEditPress).toHaveBeenCalledWith(custom);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('ekran okuyucu için uzun basış eylemi düzenleme olarak etiketlenir', () => {
    const onEditPress = jest.fn();
    const [, customCell] = cells(onEditPress);
    expect(customCell.props.accessibilityActions).toEqual([
      { name: 'longpress', label: 'categoryEdit.editTitle' },
    ]);
    act(() =>
      (customCell.props.onAccessibilityAction as (e: unknown) => void)({
        nativeEvent: { actionName: 'longpress' },
      })
    );
    expect(onEditPress).toHaveBeenCalledWith(custom);
  });

  it('varsayılan kategoride uzun basış yok', () => {
    const [defaultCell] = cells(jest.fn());
    expect(defaultCell.props.onLongPress).toBeUndefined();
  });

  it('onEditPress verilmeyen ekranlarda (işlem/tekrarlayan düzenleme) uzun basış yok', () => {
    for (const cell of cells(undefined)) {
      expect(cell.props.onLongPress).toBeUndefined();
    }
  });

  it('ızgara bileşeni silme hook’unu hiç kullanmaz', () => {
    const src = readFileSync(join(__dirname, '../CategoryPicker.tsx'), 'utf8');
    expect(src).not.toMatch(/useDeleteCategory|deleteCategory/);
  });
});
