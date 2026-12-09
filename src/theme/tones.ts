/**
 * MoneyPad renk tonları (revizyon 3). Arayüz mürekkep, kâğıt, griler ve seyrek lime üzerine
 * kurulu; pastel renkli ikon karoları YOK:
 *   - Kategori ikonları: hepsi aynı nötr karo (#EDEEF0 / koyu #2B2D32); glif kategorinin sakin
 *     "hue" rengiyle çizilir (categoryHue). Seçili kategori dolu lime + mürekkep glif.
 *   - Sistem ikonları (ayar / form satırları): nötr karo + mürekkep glif (getTone('neutral')).
 *   - Anlamlı renkler: lime = seçim / marka, yeşil = gelir / olumlu, kırmızı = aşım / hata.
 * Grafiklerde renk sıraya göre maket paletinden gelir (chartColor).
 *
 * API geriye dönük uyumlu tutuldu (ToneName / getTone / toneForColor / chartColor).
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

/** @deprecated Eski düzenleyici renkleri; kategori düzenleyici CATEGORY_HUE_SWATCHES kullanır. */
export const TONE_SWATCHES: { name: ToneName; color: string }[] = [
  { name: 'neutral', color: '#17181B' },
  { name: 'lime', color: '#C9F24A' },
  { name: 'neutral', color: '#686B73' },
  { name: 'neutral', color: '#9A9DA5' },
];

/** Eski API: sıra adları (chartColor tercih edilir). */
export const CHART_SEQUENCE: ToneName[] = ['neutral', 'lime', 'neutral', 'neutral'];

/** Her renk nötr tona düşer (kategori rengi için categoryHue kullanılır). */
export function toneNameForColor(_color?: string | null): ToneName {
  return 'neutral';
}

/** Anlamlı vurgu tonları: yeşil = gelir / olumlu, coral = uyarı / aşım. */
const LIGHT_GREEN = { bg: '#E3F3E9', fg: '#1E8A4C', solid: '#1E8A4C' };
const DARK_GREEN = { bg: 'rgba(91, 214, 139, 0.16)', fg: '#5BD68B', solid: '#5BD68B' };
const LIGHT_RED = { bg: '#FBE3E0', fg: '#C93A30', solid: '#C93A30' };
const DARK_RED = { bg: 'rgba(255, 138, 126, 0.16)', fg: '#FF8A7E', solid: '#FF8A7E' };

/**
 * 'neutral' (varsayılan karo), 'lime' (seçili / vurgu, dolu lime), 'green' (olumlu: fg metin
 * rengi), 'coral' (uyarı / aşım: fg metin rengi). Diğer adlar ('sky' dahil — eski yumuşak lime
 * tint'i revizyon 3'te kaldırıldı) nötre düşer.
 */
export function getTone(name: ToneName, dark: boolean): Tone {
  if (name === 'lime') return { name, ...(dark ? DARK_LIME : LIGHT_LIME) };
  if (name === 'green') return { name, ...(dark ? DARK_GREEN : LIGHT_GREEN) };
  if (name === 'coral') return { name, ...(dark ? DARK_RED : LIGHT_RED) };
  return { name: 'neutral', ...(dark ? DARK_NEUTRAL : LIGHT_NEUTRAL) };
}

export function toneForColor(_color: string | null | undefined, dark: boolean): Tone {
  return getTone('neutral', dark);
}

// ---------------------------------------------------------------------------------------------
// Kategori hue'ları
// ---------------------------------------------------------------------------------------------

/** Kategori glifinin sakin renk ailesi. */
export type CategoryHueName = 'olive' | 'sage' | 'slate' | 'mauve' | 'ochre' | 'clay' | 'stone';

/** Glif renkleri: açık tema / koyu tema. Karo zemini her hue için aynı nötr tondur. */
export const CATEGORY_HUES: Record<CategoryHueName, { light: string; dark: string }> = {
  olive: { light: '#6E7F25', dark: '#B5C66A' }, // market, gıda alışverişi
  sage: { light: '#4F7A62', dark: '#8DB89E' }, // sağlık, gelir (maaş / serbest)
  slate: { light: '#4D6A86', dark: '#93AECB' }, // faturalar, ulaşım
  mauve: { light: '#7D5A78', dark: '#C29BBC' }, // abonelik, eğlence
  ochre: { light: '#94702C', dark: '#D7B06E' }, // yeme-içme, kafe
  clay: { light: '#9A5A42', dark: '#DA957C' }, // alışveriş, giyim
  stone: { light: '#686B73', dark: '#A3A6AE' }, // ev / kira, diğer, varsayılan
};

const HUE_ORDER: CategoryHueName[] = ['olive', 'sage', 'slate', 'mauve', 'ochre', 'clay', 'stone'];

/**
 * Kategori düzenleyicide sunulan renkler: seçilen hue'nun açık tema hex'i mevcut `color`
 * alanına yazılır; okurken categoryHue aynı hue'ya geri eşler.
 */
export const CATEGORY_HUE_SWATCHES: { name: CategoryHueName; color: string }[] = HUE_ORDER.map(
  (name) => ({ name, color: CATEGORY_HUES[name].light })
);

/** Varsayılan (seed) kategorilerin anlamlı hue'su; name i18n anahtarıdır (bkz. 0002 migration). */
const DEFAULT_CATEGORY_HUES: Record<string, CategoryHueName> = {
  'dashboard.categories.salary': 'sage',
  'dashboard.categories.freelance': 'sage',
  'dashboard.categories.groceries': 'olive',
  'dashboard.categories.rent': 'stone',
  'dashboard.categories.transport': 'slate',
  'dashboard.categories.food': 'ochre',
  'dashboard.categories.subscriptions': 'mauve',
  'dashboard.categories.other': 'stone',
};

/** Varsayılan kategorinin anahtarı tanınmazsa seed ikonundan hue. */
const DEFAULT_ICON_HUES: Record<string, CategoryHueName> = {
  briefcase: 'sage',
  'edit-3': 'sage',
  'shopping-bag': 'olive',
  home: 'stone',
  navigation: 'slate',
  coffee: 'ochre',
  repeat: 'mauve',
  'more-horizontal': 'stone',
};

/** '#RGB' / '#RRGGBB' → [r, g, b] (0–255); geçersizse null. */
function parseHex(color: string | null | undefined): [number, number, number] | null {
  if (typeof color !== 'string') return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const hex =
    m[1].length === 3
      ? m[1]
          .split('')
          .map((c) => c + c)
          .join('')
      : m[1];
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** RGB → hue açısı (0–360) ve kroma (0–1). */
function hueAndChroma([r8, g8, b8]: [number, number, number]): { hue: number; chroma: number } {
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return { hue: 0, chroma: 0 };
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { hue: (h * 60 + 360) % 360, chroma: d };
}

/** Bu kromanın altındaki renkler gri sayılır → stone. */
const GREY_CHROMA = 0.1;

const HUE_ANGLES: { name: CategoryHueName; angle: number }[] = HUE_ORDER.filter(
  (n) => n !== 'stone'
).map((name) => ({ name, angle: hueAndChroma(parseHex(CATEGORY_HUES[name].light)!).hue }));

/** Saklı hex'i en yakın hue'ya eşler (hue açısına göre); gri / geçersiz → stone. */
export function hueNameForColor(color: string | null | undefined): CategoryHueName {
  const rgb = parseHex(color);
  if (!rgb) return 'stone';
  const normalized = `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  for (const name of HUE_ORDER) {
    const h = CATEGORY_HUES[name];
    if (h.light === normalized || h.dark === normalized) return name;
  }
  const { hue, chroma } = hueAndChroma(rgb);
  if (chroma < GREY_CHROMA) return 'stone';
  let best: CategoryHueName = 'stone';
  let bestDist = Infinity;
  for (const { name, angle } of HUE_ANGLES) {
    const diff = Math.abs(hue - angle);
    const dist = Math.min(diff, 360 - diff);
    if (dist < bestDist) {
      bestDist = dist;
      best = name;
    }
  }
  return best;
}

export type CategoryHueOptions = {
  dark: boolean;
  /** Kategori adı; varsayılan kategorilerde i18n anahtarı ('dashboard.categories.food'). */
  name?: string | null;
  isDefault?: boolean | null;
  icon?: string | null;
};

export type CategoryHue = { name: CategoryHueName; glyph: string; bg: string };

/**
 * Kategori ikonunun renkleri: nötr karo zemini + kategorinin hue'suyla glif. Varsayılan
 * kategoriler anahtarlarına (yoksa seed ikonlarına) göre anlamlı hue'yu alır; diğerleri saklı
 * hex'in en yakın hue'sunu. Saklı veri değiştirilmez, eşleme yalnızca görüntüdedir.
 */
export function categoryHue(color: string | null | undefined, opts: CategoryHueOptions): CategoryHue {
  let name: CategoryHueName | undefined;
  if (opts.isDefault) {
    name =
      (opts.name ? DEFAULT_CATEGORY_HUES[opts.name] : undefined) ??
      (opts.icon ? DEFAULT_ICON_HUES[opts.icon] : undefined);
  }
  const hue = name ?? hueNameForColor(color);
  const h = CATEGORY_HUES[hue];
  return {
    name: hue,
    glyph: opts.dark ? h.dark : h.light,
    bg: opts.dark ? DARK_NEUTRAL.bg : LIGHT_NEUTRAL.bg,
  };
}
