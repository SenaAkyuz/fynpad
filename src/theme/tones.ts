/**
 * MoneyPad (B yönü) renk tonları. Onaylı maketler tek renklidir: mürekkep, kâğıt, griler ve
 * seyrek lime. Kategori rengi kullanıcı verisidir (DB'de hex olarak durur) ama ekrana ÇİZİLMEZ;
 * her kategori nötr karo (#EDEEF0 zemin + mürekkep ikon) olarak görünür. Grafiklerde renk sıraya
 * göre maket paletinden gelir (chartColor).
 *
 * API geriye dönük uyumlu tutuldu (ToneName / getTone / toneForColor); tüm adlar nötr tona düşer,
 * yalnızca 'lime' seçili/vurgu karosu olarak kalır.
 */
export type ToneName = 'lime' | 'green' | 'teal' | 'sky' | 'violet' | 'coral' | 'amber' | 'neutral';
export type Tone = { name: ToneName; bg: string; fg: string; solid: string };

const LIGHT_NEUTRAL = { bg: '#EDEEF0', fg: '#17181B', solid: '#17181B' };
const LIGHT_LIME = { bg: '#C9F24A', fg: '#17181B', solid: '#C9F24A' };
const DARK_NEUTRAL = { bg: '#2B2D32', fg: '#F2F3F5', solid: '#F2F3F5' };
const DARK_LIME = { bg: '#C9F24A', fg: '#17181B', solid: '#C9F24A' };

/** Maketteki donut sırası: mürekkep, lime, gri, açık gri, koyu gri… */
const CHART_LIGHT = ['#17181B', '#C9F24A', '#9A9DA5', '#D9DADD', '#686B73', '#3A3C42', '#B9BCC2', '#4A4C52'];
const CHART_DARK = ['#F2F3F5', '#C9F24A', '#8D9098', '#4A4C52', '#B9BCC2', '#686B73', '#3A3C42', '#D9DADD'];

/** Grafikte i. dilimin rengi (sıra bazlı, kategori renginden bağımsız). */
export function chartColor(index: number, dark: boolean): string {
  const seq = dark ? CHART_DARK : CHART_LIGHT;
  return seq[((index % seq.length) + seq.length) % seq.length];
}

/** Kategori düzenleyicide sunulan renkler: kayıt için saklanır, ekranda nötr görünür. */
export const TONE_SWATCHES: { name: ToneName; color: string }[] = [
  { name: 'neutral', color: '#17181B' },
  { name: 'lime', color: '#C9F24A' },
  { name: 'neutral', color: '#686B73' },
  { name: 'neutral', color: '#9A9DA5' },
];

/** Eski API: sıra adları (chartColor tercih edilir). */
export const CHART_SEQUENCE: ToneName[] = ['neutral', 'lime', 'neutral', 'neutral'];

/** Her renk nötr tona düşer (maketlerde kategori renkleri yok). */
export function toneNameForColor(_color?: string | null): ToneName {
  return 'neutral';
}

/** Seyrek vurgu tonları (tur 4): yeşil = olumlu/birikim, coral = uyarı/aşım, sky = lime yumuşak zemin. */
const LIGHT_GREEN = { bg: '#E3F3E9', fg: '#1E8A4C', solid: '#1E8A4C' };
const DARK_GREEN = { bg: 'rgba(91, 214, 139, 0.16)', fg: '#5BD68B', solid: '#5BD68B' };
const LIGHT_RED = { bg: '#FBE3E0', fg: '#C93A30', solid: '#C93A30' };
const DARK_RED = { bg: 'rgba(255, 138, 126, 0.16)', fg: '#FF8A7E', solid: '#FF8A7E' };
const LIGHT_LIME_SOFT = { bg: '#F4FAD9', fg: '#3D4A0C', solid: '#C9F24A' };
const DARK_LIME_SOFT = { bg: 'rgba(201, 242, 74, 0.14)', fg: '#C9F24A', solid: '#C9F24A' };

/**
 * 'neutral' (varsayılan karo), 'lime' (seçili / vurgu, dolu lime), 'green' (olumlu yeşil tint),
 * 'coral' (uyarı kırmızı tint), 'sky' (yumuşak lime tint). Diğer adlar nötre düşer.
 */
export function getTone(name: ToneName, dark: boolean): Tone {
  if (name === 'lime') return { name, ...(dark ? DARK_LIME : LIGHT_LIME) };
  if (name === 'green') return { name, ...(dark ? DARK_GREEN : LIGHT_GREEN) };
  if (name === 'coral') return { name, ...(dark ? DARK_RED : LIGHT_RED) };
  if (name === 'sky') return { name, ...(dark ? DARK_LIME_SOFT : LIGHT_LIME_SOFT) };
  return { name: 'neutral', ...(dark ? DARK_NEUTRAL : LIGHT_NEUTRAL) };
}

export function toneForColor(_color: string | null | undefined, dark: boolean): Tone {
  return getTone('neutral', dark);
}
