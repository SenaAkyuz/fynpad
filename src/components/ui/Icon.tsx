import { memo } from 'react';
import { SvgXml } from 'react-native-svg';

import { ICON_PATHS, type IconName } from '@/components/ui/iconPaths';

export type { IconName };

export type IconProps = {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

/**
 * Lucide çizgi ikonları (bkz. iconPaths.ts). Bilinmeyen ad (ör. DB'den gelen eski bir
 * kategori ikonu) gelirse "more-horizontal" çizilir, uygulama çökmez.
 */
function IconBase({ name, size = 24, color = '#000000', strokeWidth = 1.9 }: IconProps) {
  const body = ICON_PATHS[name] ?? ICON_PATHS['more-horizontal'];
  const xml =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} />;
}

export const Icon = memo(IconBase);
