import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme/tokens';

/**
 * Yalnızca üst güvenli alanı uygulayan (`Screen edges={['top']}`) kaydırılabilir stack ekranları
 * için alt boşluk: sistem alt çubuğu (Android 3 tuşlu gezinme / iOS ana çubuk) + sabit boşluk.
 * Edge-to-edge açıkken son satırın gezinme çubuğunun altında kalmasını önler.
 */
export function useBottomInsetPadding(base: number = spacing['2xl']): number {
  const insets = useSafeAreaInsets();
  return insets.bottom + base;
}
