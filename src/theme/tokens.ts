/**
 * MoneyPad design tokens — "kâğıt ve mürekkep" + tek lime vurgu.
 * Koyu bakiye alanı (hero) her iki temada koyu; içerik beyaz/kâğıt yüzeylerde.
 */
import type { TextStyle } from 'react-native';

export const lightColors = {
  // surfaces — kâğıt: soğuk açık gri zemin, beyaz yüzeyler
  background: '#f2f3f5',
  surface: '#f2f3f5',
  surfaceDim: '#d9dade',
  surfaceBright: '#ffffff',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f7f7f8',
  surfaceContainer: '#edeef0',
  surfaceContainerHigh: '#e6e7ea',
  surfaceContainerHighest: '#dedfe3',
  surfaceVariant: '#e6e7ea',
  surfaceTint: '#17181b',
  inverseSurface: '#17181b',
  inverseOnSurface: '#f2f3f5',

  // text on surfaces — mürekkep
  onBackground: '#17181b',
  onSurface: '#17181b',
  onSurfaceVariant: '#686b73',

  // borders
  outline: '#9a9da5',
  outlineVariant: '#e1e2e6',

  // primary — mürekkep (ana eylemler siyah dolgu, beyaz metin)
  primary: '#17181b',
  onPrimary: '#ffffff',
  // primaryContainer — açık lime tonu (seçili chip, avatar)
  primaryContainer: '#e6f7b0',
  onPrimaryContainer: '#2e3a06',
  inversePrimary: '#c9f24a',
  primaryFixed: '#e6f7b0',
  primaryFixedDim: '#c9f24a',
  onPrimaryFixed: '#1f2704',
  onPrimaryFixedVariant: '#3d4a0c',

  // accent — lime; yalnızca "ekle" gibi tek vurgu noktalarında
  accent: '#c9f24a',
  onAccent: '#17181b',

  // secondary (gelir)
  secondary: '#1e8a4c',
  onSecondary: '#ffffff',
  secondaryContainer: '#ddf3e4',
  onSecondaryContainer: '#0e5a2e',
  secondaryFixed: '#ddf3e4',
  secondaryFixedDim: '#9fd9b3',
  onSecondaryFixed: '#06311a',
  onSecondaryFixedVariant: '#0e5a2e',

  // tertiary (gider)
  tertiary: '#c93a30',
  onTertiary: '#ffffff',
  tertiaryContainer: '#fbe3e0',
  onTertiaryContainer: '#8a1e17',
  tertiaryFixed: '#fbe3e0',
  tertiaryFixedDim: '#f2a9a2',
  onTertiaryFixed: '#4a0b07',
  onTertiaryFixedVariant: '#8a1e17',

  // error
  error: '#c4302b',
  onError: '#ffffff',
  errorContainer: '#fbe3e0',
  onErrorContainer: '#7a1712',

  // koyu bakiye alanı (dashboard üstü) — her iki temada koyu
  hero: '#17181b',
  onHero: '#f2f3f5',
  onHeroVariant: '#8d9098',
  heroContainer: '#232428',
  // hero üstü anlamsal tonlar (zemin iki temada koyu): olumlu fark/gelir, aşım/hata/gider
  onHeroPositive: '#5bd68b',
  onHeroNegative: '#ff8a7e',

  // alt menü (koyu hap)
  navBackground: '#17181b',
  navIcon: '#8d9098',
  navActive: '#ffffff',
  navActiveIcon: '#17181b',

  // marka: karşılama zemini üstündeki kırık beyaz
  offWhite: '#f4f4f0',

  // devre dışı kontroller (buton/hap): opaklık yerine sabit, okunur zemin + metin çifti
  disabled: '#e3e4e8',
  onDisabled: '#8a8d95',
} as const;

/** Renk değerleri string'e genişletilir ki dark paleti aynı şekle uysun. */
export type ThemeColors = { [K in keyof typeof lightColors]: string };

export const darkColors: ThemeColors = {
  background: '#16171a',
  surface: '#16171a',
  surfaceDim: '#101113',
  surfaceBright: '#2a2c31',
  surfaceContainerLowest: '#1c1d21',
  surfaceContainerLow: '#1f2024',
  surfaceContainer: '#24262a',
  surfaceContainerHigh: '#2b2d32',
  surfaceContainerHighest: '#33353b',
  surfaceVariant: '#2b2d32',
  surfaceTint: '#f2f3f5',
  inverseSurface: '#f2f3f5',
  inverseOnSurface: '#17181b',

  onBackground: '#f2f3f5',
  onSurface: '#f2f3f5',
  onSurfaceVariant: '#9a9da5',

  outline: '#6c6f77',
  outlineVariant: '#313338',

  primary: '#f2f3f5',
  onPrimary: '#17181b',
  primaryContainer: '#34401a',
  onPrimaryContainer: '#ddf5a0',
  inversePrimary: '#17181b',
  primaryFixed: '#e6f7b0',
  primaryFixedDim: '#c9f24a',
  onPrimaryFixed: '#1f2704',
  onPrimaryFixedVariant: '#3d4a0c',

  accent: '#c9f24a',
  onAccent: '#17181b',

  secondary: '#5bd68b',
  onSecondary: '#06311a',
  secondaryContainer: '#123a24',
  onSecondaryContainer: '#a6ebc0',
  secondaryFixed: '#ddf3e4',
  secondaryFixedDim: '#9fd9b3',
  onSecondaryFixed: '#06311a',
  onSecondaryFixedVariant: '#0e5a2e',

  tertiary: '#ff7a6e',
  onTertiary: '#4a0b07',
  tertiaryContainer: '#4a1a16',
  onTertiaryContainer: '#ffc9c2',
  tertiaryFixed: '#fbe3e0',
  tertiaryFixedDim: '#f2a9a2',
  onTertiaryFixed: '#4a0b07',
  onTertiaryFixedVariant: '#8a1e17',

  error: '#ff8a80',
  onError: '#4a0b07',
  errorContainer: '#4a1a16',
  onErrorContainer: '#ffc9c2',

  hero: '#0f1012',
  onHero: '#f2f3f5',
  onHeroVariant: '#8d9098',
  heroContainer: '#1f2024',
  onHeroPositive: '#5bd68b',
  onHeroNegative: '#ff8a7e',

  navBackground: '#2a2c31',
  navIcon: '#8d9098',
  navActive: '#f2f3f5',
  navActiveIcon: '#17181b',

  offWhite: '#f4f4f0',

  disabled: '#2c2e33',
  onDisabled: '#7c7f87',
};

export const typography = {
  headlineXl: { fontFamily: 'Geist_600SemiBold', fontSize: 40, fontWeight: '600', lineHeight: 44, letterSpacing: -1.6 },
  headlineXlMobile: { fontFamily: 'Geist_600SemiBold', fontSize: 34, fontWeight: '600', lineHeight: 40, letterSpacing: -1.2 },
  headlineLg: { fontFamily: 'Geist_600SemiBold', fontSize: 28, fontWeight: '600', lineHeight: 34, letterSpacing: -0.7 },
  headlineMd: { fontFamily: 'Geist_600SemiBold', fontSize: 22, fontWeight: '600', lineHeight: 28, letterSpacing: -0.4 },
  headlineSm: { fontFamily: 'Geist_600SemiBold', fontSize: 18, fontWeight: '600', lineHeight: 24, letterSpacing: -0.2 },
  bodyLg: { fontFamily: 'Geist_400Regular', fontSize: 17, fontWeight: '400', lineHeight: 26 },
  bodyMd: { fontFamily: 'Geist_400Regular', fontSize: 15, fontWeight: '400', lineHeight: 22 },
  /** Liste/kart satır başlığı (ayarlar, seçiciler, kartlar): 15/600. */
  titleSm: { fontFamily: 'Geist_600SemiBold', fontSize: 15, fontWeight: '600', lineHeight: 20, letterSpacing: -0.1 },
  labelMd: { fontFamily: 'Geist_500Medium', fontSize: 14, fontWeight: '500', lineHeight: 20 },
  /** Satır açıklaması / ipucu: 13/400. */
  caption: { fontFamily: 'Geist_400Regular', fontSize: 13, fontWeight: '400', lineHeight: 18 },
  labelSm: { fontFamily: 'Geist_500Medium', fontSize: 12, fontWeight: '500', lineHeight: 16 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  // semantic aliases (DESIGN.md)
  base: 8,
  containerMargin: 24,
  gutter: 16,
  stackSm: 12,
  stackMd: 24,
  stackLg: 40,
} as const;

export const radii = {
  sm: 4,
  DEFAULT: 8,
  md: 12, // buttons, inputs
  lg: 16,
  xl: 24, // cards, primary containers
  full: 9999, // pills, chips
} as const;

export const shadows = {
  // Yalnızca gerçekten yüzen öğeler (alt menü, toast) için.
  // Yüzen alt menü ve toast: zeminden ayrılacak kadar, ağır değil.
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
} as const;

/** Tüm alttan açılan menü ve diyalogların arka plan karartması (iki temada aynı). */
export const SCRIM = 'rgba(15, 16, 18, 0.55)';
