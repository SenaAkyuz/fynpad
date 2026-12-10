import { foldText } from '@/lib/textParse';
import type { Category, CategoryKind } from '@/types';

/**
 * Cihaz içi kategori önerisi. Sunucuya hiçbir şey gönderilmez:
 *  1) Kullanıcının kendi geçmişi: not kelimeleri → seçtiği kategori sıklığı. Kullanıcı öneriyi
 *     düzeltip kaydettiğinde bu kayıt da geçmişe girer; model kendiliğinden öğrenir.
 *  2) Kategori adının metinde geçmesi (özel kategoriler dahil).
 *  3) Varsayılan kategoriler için küçük TR/EN anahtar kelime sözlüğü.
 */

type HistoryTx = { categoryId: string; kind: CategoryKind; note: string | null };

export type CategoryModel = {
  /** kök → (kategori → adet) */
  stems: Map<string, Map<string, number>>;
};

export type CategorySuggestion = {
  categoryId: string;
  score: number;
  source: 'history' | 'name' | 'keyword';
};

const STOP = new Set([
  'icin',
  'ile',
  've',
  'bir',
  'bu',
  'da',
  'de',
  'the',
  'and',
  'for',
  'with',
  'from',
  'to',
  'at',
  'on',
  'of',
]);

/** Kelime kökü: Türkçe ekleri kabaca yutmak için ilk 5 harf ("migrosa" → "migro"). */
function stemsOf(text: string): string[] {
  const out = new Set<string>();
  for (const w of foldText(text).split(/[^a-z0-9]+/)) {
    if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) continue;
    out.add(w.slice(0, 5));
  }
  return [...out];
}

const CASE_SUFFIXES = [
  '',
  'a',
  'e',
  'ya',
  'ye',
  'da',
  'de',
  'ta',
  'te',
  'dan',
  'den',
  'tan',
  'ten',
  'in',
  'un',
  'nin',
  'nun',
  'ci',
  'cu',
];

/** Anahtar kelime eşleşmesi: kısa kelimelerde yalnızca hal ekleri ("bimden"), uzunlarda ≤4 harf ek. */
function hasKeyword(words: readonly string[], k: string): boolean {
  // Çok kelimeli ("burger king", "apple music"): ardışık kelimeler; son kelimede ≤4 harf ek.
  if (k.includes(' ')) {
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^| )${esc}[a-z']{0,4}( |$)`).test(words.join(' '));
  }
  return words.some((w) => {
    if (!w.startsWith(k)) return false;
    const rest = w.slice(k.length);
    return k.length <= 4 ? CASE_SUFFIXES.includes(rest.replace(/^'/, '')) : rest.length <= 4;
  });
}

export function buildCategoryModel(transactions: readonly HistoryTx[]): CategoryModel {
  const stems = new Map<string, Map<string, number>>();
  for (const tx of transactions) {
    if (!tx.note) continue;
    for (const s of stemsOf(tx.note)) {
      let m = stems.get(s);
      if (!m) stems.set(s, (m = new Map()));
      m.set(tx.categoryId, (m.get(tx.categoryId) ?? 0) + 1);
    }
  }
  return { stems };
}

/** Varsayılan kategori anahtarı (dashboard.categories.X) → anahtar kelime kökleri. */
const KEYWORDS: Record<string, string[]> = {
  groceries: [
    'market',
    'migros',
    'a101',
    'bim',
    'sok',
    'carrefour',
    'bakkal',
    'manav',
    'kasap',
    'firin',
    'ekmek',
    'getir',
    'macro',
    'file',
    'hakmar',
    'grocer',
    'super',
    'tesco',
    'lidl',
    'aldi',
    'walmart',
    'sut',
    'yumurta',
    'peynir',
    'meyve',
    'sebze',
    'sarkuteri',
    'bakliyat',
    'deterjan',
    'temizlik',
    'tuvalet kagidi',
    'supermarket',
    'metro market',
    'kim market',
    'onur market',
    'mopas',
    'happy center',
    'gimsa',
    'tarim kredi',
    'groceries',
    'milk',
    'eggs',
    'vegetables',
    'fruit',
    'costco',
    'sainsbury',
    'asda',
    'morrisons',
    'kroger',
    'safeway',
    'whole foods',
    'trader joe',
    'edeka',
    'rewe',
    'netto',
  ],
  food: [
    'yemek',
    'restoran',
    'lokanta',
    'kahve',
    'kafe',
    'cafe',
    'starbucks',
    'burger',
    'pizza',
    'doner',
    'kebap',
    'cay',
    'tatli',
    'yemeksepeti',
    'kahvalti',
    'ogle',
    'aksam',
    'coffee',
    'lunch',
    'dinner',
    'breakfast',
    'restaurant',
    'meal',
    'snack',
    'mcdonald',
    'simit',
    'pogaca',
    'borek',
    'acma',
    'lahmacun',
    'pide',
    'kofte',
    'durum',
    'tost',
    'sandvic',
    'dondurma',
    'baklava',
    'kunefe',
    'corba',
    'iskender',
    'manti',
    'cigkofte',
    'kokorec',
    'midye',
    'balik',
    'meyhane',
    'bira',
    'sarap',
    'raki',
    'meze',
    'cafe nero',
    'kahve dunyasi',
    'espressolab',
    'burger king',
    'popeyes',
    'kfc',
    'dominos',
    'little caesars',
    'trendyol yemek',
    'getir yemek',
    'yemek sepeti',
    'pastane',
    'pasta',
    'kek',
    'kurabiye',
    'cikolata',
    'atistirmalik',
    'icecek',
    'meyve suyu',
    'ayran',
    'limonata',
    'sandwich',
    'sushi',
    'ramen',
    'taco',
    'bakery',
    'donut',
    'bagel',
    'tea',
    'juice',
    'drink',
    'beer',
    'wine',
    'pub',
    'brunch',
    'takeaway',
    'takeout',
    'delivery',
    'deliveroo',
    'doordash',
    'ubereats',
    'just eat',
    'subway',
    'chipotle',
    'costa',
    'pret',
    'dunkin',
  ],
  transport: [
    'taksi',
    'taxi',
    'uber',
    'bitaksi',
    'benzin',
    'akaryakit',
    'yakit',
    'mazot',
    'dizel',
    'otobus',
    'metro',
    'metrobus',
    'marmaray',
    'vapur',
    'istanbulkart',
    'dolmus',
    'otopark',
    'park',
    'kopru',
    'otoyol',
    'hgs',
    'ogs',
    'opet',
    'shell',
    'petrol',
    'fuel',
    'gas',
    'bus',
    'train',
    'tren',
    'parking',
    'ucak',
    'thy',
    'pegasus',
    'ajet',
    'anadolujet',
    'sunexpress',
    'havalimani',
    'havaist',
    'havabus',
    'tramvay',
    'teleferik',
    'feribot',
    'ido',
    'budo',
    'marti',
    'scooter',
    'bisiklet',
    'kiralik arac',
    'arac kiralama',
    'yht',
    'obilet',
    'flight',
    'airline',
    'airport',
    'subway',
    'tube',
    'metro card',
    'oyster',
    'lyft',
    'bolt',
    'cabify',
    'toll',
    'car wash',
    'oto yikama',
    'lastik',
    'yag degisimi',
    'muayene',
    'kasko',
    'trafik sigortasi',
  ],
  rent: [
    'kira',
    'aidat',
    'rent',
    'kirasi',
    'ev sahibi',
    'mortgage',
    'landlord',
    'depozito',
  ],
  subscriptions: [
    'netflix',
    'spotify',
    'youtube',
    'icloud',
    'disney',
    'prime',
    'chatgpt',
    'exxen',
    'blutv',
    'gain',
    'abonelik',
    'subscription',
    'apple music',
    'apple tv',
    'amazon prime',
    'xbox',
    'playstation',
    'ps plus',
    'game pass',
    'tod',
    'bein',
    'digiturk',
    'tivibu',
    'dsmart',
    'mubi',
    'duolingo',
    'linkedin',
    'adobe',
    'canva',
    'microsoft 365',
    'office 365',
    'google one',
    'claude',
    'openai',
    'hbo',
    'paramount',
    'hulu',
    'twitch',
    'patreon',
    'membership',
    'uyelik',
    'tidal',
    'deezer',
    'audible',
    'storytel',
    'todo',
    'notion',
    'dropbox',
  ],
  salary: [
    'maas',
    'bordro',
    'salary',
    'payroll',
    'ikramiye',
    'prim',
    'bonus',
    'avans',
    'mesai',
    'yan gelir',
    'tazminat',
    'emekli maasi',
    'wage',
    'wages',
    'paycheck',
    'pension',
  ],
  freelance: [
    'freelance',
    'serbest',
    'proje',
    'project',
    'musteri',
    'client',
    'invoice',
    'fatura kestim',
    'komisyon',
    'danismanlik',
    'consulting',
    'commission',
    'upwork',
    'fiverr',
    'gig',
  ],
};

const KEY_PREFIX = 'dashboard.categories.';

export function suggestCategory(
  model: CategoryModel,
  text: string,
  kind: CategoryKind,
  categories: readonly Category[],
  /** Kategorinin görünen adı (varsayılanlarda çevrilmiş). */
  labelOf: (c: Category) => string
): CategorySuggestion | null {
  const stems = stemsOf(text);
  if (stems.length === 0) return null;
  const words = foldText(text)
    .split(/[^a-z0-9']+/)
    .filter(Boolean);
  const pool = categories.filter((c) => c.kind === kind && c.name !== `${KEY_PREFIX}other`);
  if (pool.length === 0) return null;
  const ids = new Set(pool.map((c) => c.id));
  const score = new Map<string, number>();
  const source = new Map<string, CategorySuggestion['source']>();
  const add = (id: string, v: number, src: CategorySuggestion['source']) => {
    const prev = score.get(id) ?? 0;
    score.set(id, prev + v);
    if (!source.has(id) || v >= 1) source.set(id, src);
  };

  // 1) Geçmiş: kök başına payı (adet / toplam+1) → tek görülen kök zayıf, tekrarlanan güçlü.
  for (const s of stems) {
    const m = model.stems.get(s);
    if (!m) continue;
    let total = 0;
    for (const n of m.values()) total += n;
    for (const [id, n] of m) if (ids.has(id)) add(id, (2 * n) / (total + 1), 'history');
  }
  // 2) Kategori adı metinde geçiyor.
  for (const c of pool) {
    const nameStems = stemsOf(labelOf(c));
    if (nameStems.length > 0 && nameStems.every((n) => stems.includes(n))) add(c.id, 1.5, 'name');
  }
  // 3) Sözlük (yalnızca varsayılan kategoriler).
  for (const c of pool) {
    if (!c.name.startsWith(KEY_PREFIX)) continue;
    if (KEYWORDS[c.name.slice(KEY_PREFIX.length)]?.some((k) => hasKeyword(words, k))) {
      add(c.id, 1, 'keyword');
    }
  }

  let best: CategorySuggestion | null = null;
  for (const [id, v] of score) {
    if (!best || v > best.score) best = { categoryId: id, score: v, source: source.get(id)! };
  }
  return best && best.score >= 0.6 ? best : null;
}
