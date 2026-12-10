import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { BRAND_PATHS, type BrandPathKey } from '@/components/ui/brandPaths';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { lightColors } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Simple Icons (CC0) yolu olan markalar + renkleri. */
const BRAND_COLORS: Record<BrandPathKey, string> = {
  netflix: '#E50914',
  spotify: '#1DB954',
  youtube: '#FF0000',
  apple: lightColors.onSurface,
  icloud: '#3693F3',
};

/** Açık logo seti olmayan markalar için monogram. */
const MONOGRAMS: Record<string, { text: string; color: string }> = {
  disney: { text: 'D+', color: '#113CCF' },
  amazon: { text: 'a', color: '#E88B00' },
  gpt: { text: 'GPT', color: lightColors.onSurface },
  chatgpt: { text: 'GPT', color: lightColors.onSurface },
};

export type BrandTileProps = {
  /** Servis anahtarı (ör. 'netflix') ya da genel bir ikon adı. */
  brand?: string | null;
  /** Marka bulunamazsa çizilecek ikon. */
  fallbackIcon?: IconName;
  fallbackColor?: string;
  size?: number;
  /** 'paper' (varsayılan): #F2F3F5 karo (maket listeleri/sheet). 'white': kâğıt kart üstünde beyaz karo. */
  surface?: 'paper' | 'white';
};

/** Abonelik servisi karosu: kâğıt (#F2F3F5) kare + marka logosu / monogram / ikon. */
export function BrandTile({
  brand,
  fallbackIcon = 'repeat',
  fallbackColor,
  size = 44,
  surface = 'paper',
}: BrandTileProps) {
  const { colors, resolved } = useTheme();
  const isDark = resolved === 'dark';
  const key = (brand ?? '').toLowerCase();
  const inner = Math.round(size * 0.5);
  const tileBg = surface === 'white' ? colors.surfaceContainerLowest : colors.background;

  let content;
  if (key in BRAND_PATHS) {
    const k = key as BrandPathKey;
    const fill = k === 'apple' && isDark ? colors.onSurface : BRAND_COLORS[k];
    content = (
      <SvgXml
        xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill}"><path d="${BRAND_PATHS[k]}"/></svg>`}
        width={inner}
        height={inner}
      />
    );
  } else if (MONOGRAMS[key]) {
    const m = MONOGRAMS[key];
    const color = m.color === lightColors.onSurface ? colors.onSurface : m.color;
    content = (
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: 'Geist_700Bold',
          fontWeight: '700',
          fontSize: m.text.length > 2 ? size * 0.26 : size * 0.36,
          letterSpacing: -0.5,
          color,
        }}
      >
        {m.text}
      </Text>
    );
  } else {
    content = <Icon name={fallbackIcon} size={inner} color={fallbackColor ?? colors.onSurface} />;
  }

  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: tileBg,
        },
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
