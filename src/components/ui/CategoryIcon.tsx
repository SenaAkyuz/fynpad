import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { useTheme } from '@/theme/useTheme';
import { getTone, toneForColor, type ToneName } from '@/theme/tones';

export type CategoryIconProps = {
  /** Lucide ikon adı (DB'den gelir; bilinmeyen ad güvenle "more-horizontal" olur). */
  icon?: string | null;
  /** Kategori rengi (hex); en yakın MoneyPad tonuna eşlenir. */
  color?: string | null;
  /** Rengi doğrudan tonla vermek için (ör. ayarlar bölümleri). */
  tone?: ToneName;
  size?: number;
  /** 'circle' (varsayılan) ya da yuvarlatılmış kare. */
  shape?: 'circle' | 'square';
  /** Seçili: lime zemin + mürekkep ikon (mockup). */
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Kategori / bölüm ikon karosu: yumuşak ton zemini + koyu tonlu çizgi ikon. */
export function CategoryIcon({
  icon,
  color,
  tone,
  size = 44,
  shape = 'circle',
  selected = false,
  style,
}: CategoryIconProps) {
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  const t = tone ? getTone(tone, dark) : toneForColor(color, dark);
  const bg = selected ? colors.accent : t.bg;
  const fg = selected ? colors.onAccent : t.fg;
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
      <Icon name={((icon || 'more-horizontal') as IconName)} size={Math.round(size * 0.46)} color={fg} strokeWidth={2} />
    </View>
  );
}
