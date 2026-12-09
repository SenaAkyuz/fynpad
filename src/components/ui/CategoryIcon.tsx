import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { useTheme } from '@/theme/useTheme';
import { categoryHue, getTone, type ToneName } from '@/theme/tones';
import type { Category } from '@/types';

export type CategoryIconProps = {
  /** Lucide ikon adı (DB'den gelir; bilinmeyen ad güvenle "more-horizontal" olur). */
  icon?: string | null;
  /** Kategori rengi (hex); en yakın kategori hue'suna eşlenir, glif o renkte çizilir. */
  color?: string | null;
  /**
   * Kategorinin kendisi: varsayılan kategoriler anahtarlarına göre anlamlı hue'yu alır.
   * `icon` / `color` verilmezse buradan okunur.
   */
  category?: Pick<Category, 'name' | 'isDefault' | 'icon' | 'color'> | null;
  /**
   * Sistem ikonları için ton (kategori değil): 'lime' dolu lime karo (seçim / marka), diğerleri
   * nötr karo + mürekkep glif. Verilirse kategori hue'su kullanılmaz. `tone`, `color` ve
   * `category` hiçbiri verilmezse de sistem ikonu (nötr karo + mürekkep) çizilir.
   */
  tone?: ToneName;
  size?: number;
  /** 'circle' (varsayılan) ya da yuvarlatılmış kare. */
  shape?: 'circle' | 'square';
  /** Seçili: lime zemin + mürekkep ikon (mockup). */
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Kategori / sistem ikon karosu. Kategori: nötr karo + kategori hue'sunda glif. Sistem (`tone`):
 * nötr karo + mürekkep glif, 'lime' dolu lime. Seçili: lime zemin + mürekkep glif.
 */
export function CategoryIcon({
  icon,
  color,
  category,
  tone,
  size = 44,
  shape = 'circle',
  selected = false,
  style,
}: CategoryIconProps) {
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  let bg: string;
  let fg: string;
  if (selected) {
    bg = colors.accent;
    fg = colors.onAccent;
  } else if (tone || (color == null && category == null)) {
    // Sistem ikonu: yalnızca lime anlamlı (seçim / marka); diğer tonlar nötr karo + mürekkep.
    const t = getTone(tone === 'lime' ? 'lime' : 'neutral', dark);
    bg = t.bg;
    fg = t.fg;
  } else {
    const h = categoryHue(color ?? category?.color, {
      dark,
      name: category?.name,
      isDefault: category?.isDefault,
      icon: icon ?? category?.icon,
    });
    bg = h.bg;
    fg = h.glyph;
  }
  const glyph = icon ?? category?.icon;
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: shape === 'circle' ? size / 2 : Math.round(size * 0.3),
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Icon name={((glyph || 'more-horizontal') as IconName)} size={Math.round(size * 0.46)} color={fg} strokeWidth={2} />
    </View>
  );
}
