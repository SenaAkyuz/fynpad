import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { typography, type TypographyVariant, type ThemeColors } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type TextColor = keyof ThemeColors;

export type TextProps = RNTextProps & {
  /** tipografi tokenı; varsayılan bodyMd */
  variant?: TypographyVariant;
  /** tema renk anahtarı; varsayılan onSurface */
  color?: TextColor;
};

/**
 * Tema-farkındalıklı Text. fontFamily / lineHeight / letterSpacing tokendan gelir.
 * Hiçbir komponent doğrudan fontFamily yazmasın — hep bunun üzerinden.
 */
/**
 * Sistem yazı ölçeğinin üst sınırı. Büyük yazı açık kullanıcı metni büyük görür (1,4 kata kadar),
 * ama %200'de başlık, sekme ve tutarlar "…" ile kesilmez. Tek tek bileşen daha düşük bir sınır
 * verebilir (ör. dar hap içindeki etiket).
 */
export const MAX_FONT_SCALE = 1.4;

export function Text({ variant = 'bodyMd', color = 'onSurface', style, maxFontSizeMultiplier, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_FONT_SCALE}
      style={[typography[variant], { color: colors[color] }, style]}
      {...rest}
    />
  );
}
