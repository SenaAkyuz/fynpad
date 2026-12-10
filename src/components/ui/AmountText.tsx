import { Text as RNText, type StyleProp, type TextStyle } from 'react-native';

import { formatCurrency, roundToWholeUnits } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type AmountTextProps = {
  amount: number;
  currency: Currency;
  locale: Locale;
  /** Ana rakam boyutu. 28 ve üstünde ondalık kısım ~%60 ve soluk; altında aynı boyut, soluk renk. */
  size?: number;
  color?: string;
  /** Ondalık + sembol rengi (varsayılan onSurfaceVariant). */
  dimColor?: string;
  /** '+' / '−' işareti göster (işlem satırları). */
  signed?: boolean;
  weight?: '500' | '600' | '700';
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** Dar alanlarda (karolar) yazıyı sığdırmak için küçült. Büyük boyutlarda (28+) zaten açık. */
  shrinkToFit?: boolean;
  /** true → ondalık kısmı hiç gösterme (ör. hero karoları). */
  hideDecimals?: boolean;
};

/**
 * Locale'e göre biçimlenmiş tutar; ondalık kısım küçük ve soluk ("₺24.580,40").
 * Tabular rakamlar; büyük boyutlarda erişilebilirlik büyütmesi 1.3x ile sınırlı.
 */
export function AmountText({
  amount,
  currency,
  locale,
  size = 17,
  color,
  dimColor,
  signed = false,
  weight = '600',
  style,
  numberOfLines = 1,
  shrinkToFit = false,
  hideDecimals = false,
}: AmountTextProps) {
  const { colors } = useTheme();
  const main = color ?? colors.onSurface;
  // Anlam taşıyan renkte (kırmızı/yeşil) ondalık da aynı renkte kalır: "−₺1.250,00" yarısı kırmızı
  // yarısı gri/siyah görünmez. Nötr renklerde (mürekkep, beyaz) ondalık soluk çizilir.
  const neutral =
    color == null ||
    color === colors.onSurface ||
    color === colors.onSurfaceVariant ||
    color === colors.onHero ||
    color === colors.onHeroVariant ||
    color === colors.outline;
  const dim = neutral ? (dimColor ?? colors.onSurfaceVariant) : color;
  // hideDecimals: ondalık KESİLMEZ, tek kurala göre yuvarlanır (roundToWholeUnits) — aynı tutar
  // compact gösterimle (formatCompactCurrency) her yerde aynı tam sayıya çıkar.
  const value = hideDecimals ? roundToWholeUnits(amount, currency) : amount;
  const formatted = formatCurrency(Math.abs(value), currency, locale);
  const sep = locale === 'tr' ? ',' : '.';
  const idx = formatted.lastIndexOf(sep);
  // "12.347,50 €" gibi sonda sembol olan biçimlerde ondalık + sembol birlikte soluk kalır.
  const head = idx > 0 ? formatted.slice(0, idx) : formatted;
  const rawTail = idx > 0 ? formatted.slice(idx) : '';
  // Sonda sembol varsa ("12.347,50 €") ondalık gizlenirken sembol korunur.
  const tail = hideDecimals ? rawTail.replace(/^[.,]\d+/, '') : rawTail;
  const big = size >= 28;
  const sign = signed ? (value < 0 ? '−' : '+') : value < 0 ? '−' : '';
  const family = weight === '700' ? 'Geist_700Bold' : weight === '500' ? 'Geist_500Medium' : 'Geist_600SemiBold';

  return (
    <RNText
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={big || shrinkToFit}
      minimumFontScale={0.6}
      maxFontSizeMultiplier={big ? 1.15 : 1.3}
      style={[
        {
          fontFamily: family,
          fontWeight: weight,
          fontSize: size,
          lineHeight: Math.round(size * 1.15),
          letterSpacing: size >= 28 ? -size * 0.04 : -0.2,
          color: main,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {sign}
      {head}
      {tail ? (
        <RNText style={big ? { fontSize: Math.round(size * 0.6), color: dim, letterSpacing: 0 } : { color: dim }}>
          {tail}
        </RNText>
      ) : null}
    </RNText>
  );
}
