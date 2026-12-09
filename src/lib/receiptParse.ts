import { foldText, type ParsedTransaction } from '@/lib/textParse';
import type { Currency } from '@/types';

/**
 * Fiş metni (cihaz içi OCR çıktısı) → tutar, tarih, işyeri. Kural tabanlı; ağ kullanmaz.
 * Sonuç yalnızca formu ön doldurur, kullanıcı kaydetmeden önce görür ve düzeltir.
 */

export type ReceiptContext = {
  locale: 'tr' | 'en';
  /** Kullanıcının yerel bugünü, 'YYYY-MM-DD'. */
  today: string;
};

/**
 * Fiş satırı türleri. Sınıflandırma katlanmış (küçük harf, aksansız) metinle ve SIRAYLA yapılır:
 * "ara toplam" / "toplam kdv" gibi satırlar "toplam" sanılmasın diye özel türler önce denenir.
 */
type LineKind =
  | 'grand'
  | 'total'
  | 'subtotal'
  | 'discount'
  | 'tax'
  | 'cash'
  | 'card'
  | 'change'
  | 'ignore';

const KIND_RULES: readonly [LineKind, RegExp][] = [
  ['change', /para ?ustu|\bchange\b|\bustu\b/],
  ['ignore', /\bpuan|\bpoints?\b|\biade\b|\brefund|\bbakiye|\bonceki|\bkalan\b/],
  ['subtotal', /ara ?toplam|\bsub ?-?total|mal hizmet toplam|\bara top\b/],
  ['discount', /indirim|iskonto|\bdiscount|kampanya|promosyon|\bkupon|\bcoupon|\bsavings?\b/],
  // "Vergiler dahil toplam" bir genel toplamdır; vergi satırı sanılmasın.
  ['grand', /genel toplam|grand total|amount due|balance due|total due|odenecek|vergiler dahil|\bnet total/],
  ['tax', /\bkdv|topkdv|\bvat\b|\btax\b|\bgst\b|\botv\b|vergi/],
  ['cash', /\bnakit|\bcash\b|tendered|\bpesin/],
  ['card', /\bkart|\bcard\b|\bvisa\b|master ?card|\bamex|\bbanka\b|\bdebit|\bcredit|\bpos\b|temassiz|contactless/],
  ['total', /toplam|\btotal\b|\btutar|\bamount\b|\btop\b/],
];

function kindOf(line: string): LineKind | null {
  const f = ` ${foldText(line)} `;
  for (const [kind, re] of KIND_RULES) if (re.test(f)) return kind;
  return null;
}

const MERCHANT_SKIP = [
  'fis',
  'fatura',
  'receipt',
  'invoice',
  'tarih',
  'date',
  'saat',
  'time',
  'hosgeldiniz',
  'welcome',
  'tesekkur',
  'thank',
  'vergi',
  'v.d',
  'vkn',
  'tckn',
  'mersis',
  'tel',
  'adres',
  'no:',
  'kasiyer',
  'cashier',
];

const MONEY_RE = /[*#]?\s?\d{1,3}(?:[.,\s]\d{3})*[.,]\d{2}(?!\d)|[*#]?\s?\d+[.,]\d{2}(?!\d)/g;

/** "*1.250,50" / "1,250.50" / "12.50" → sayı. Son ayraç ve ardından 2 hane: ondalık. */
export function parseMoneyToken(token: string): number | null {
  const s = token.replace(/[*#\s]/g, '');
  const m = /^(\d[\d.,]*)[.,](\d{2})$/.exec(s);
  if (!m) return null;
  const int = m[1].replace(/[.,]/g, '');
  if (!/^\d+$/.test(int)) return null;
  const v = Number(`${int}.${m[2]}`);
  return Number.isFinite(v) && v > 0 && v < 10_000_000 ? v : null;
}

function moneyIn(line: string): number[] {
  const out: number[] = [];
  for (const m of line.matchAll(MONEY_RE)) {
    const v = parseMoneyToken(m[0]);
    if (v != null) out.push(v);
  }
  return out;
}

const hasAny = (folded: string, words: readonly string[]) => words.some((w) => folded.includes(w));

function currencyIn(text: string): Currency | undefined {
  const f = foldText(text);
  if (/₺|\btl\b|\btry\b/.test(f)) return 'TRY';
  if (/€|\beur\b/.test(f)) return 'EUR';
  if (/£|\bgbp\b/.test(f)) return 'GBP';
  if (/\$|\busd\b/.test(f)) return 'USD';
  // Sembol yok: Türkçe fiş işaretleri varsa TL (ana para birimi EUR olan kullanıcıda bile).
  if (TR_RECEIPT_RE.test(` ${f} `)) return 'TRY';
  return undefined;
}

const pad = (n: number) => String(n).padStart(2, '0');

function validDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function dateIn(line: string, locale: 'tr' | 'en'): string | null {
  const iso = /\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b/.exec(line);
  if (iso) return validDate(+iso[1], +iso[2], +iso[3]);
  const m = /\b(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})\b/.exec(line);
  if (!m) return null;
  const a = +m[1];
  const b = +m[3];
  const y = m[4].length === 2 ? 2000 + +m[4] : +m[4];
  // Nokta/tire: gün.ay (TR/AB fişleri). Eğik çizgi: EN'de ay/gün, gün > 12 ise gün/ay.
  const mdy = m[2] === '/' && locale === 'en';
  return mdy ? (validDate(y, a, b) ?? validDate(y, b, a)) : validDate(y, b, a);
}

function titleCase(s: string, locale: 'tr' | 'en'): string {
  const loc = locale === 'tr' ? 'tr' : 'en';
  return s
    .toLocaleLowerCase(loc)
    .split(/\s+/)
    .map((w) => (w ? w[0].toLocaleUpperCase(loc) + w.slice(1) : w))
    .join(' ');
}

function merchantIn(lines: readonly string[], locale: 'tr' | 'en'): string {
  for (const raw of lines.slice(0, 6)) {
    const line = raw.trim();
    const letters = line.replace(/[^\p{L}]/gu, '');
    if (letters.length < 3) continue;
    // Çoğunluğu rakam olan satırlar (adres, telefon, vergi no) işyeri adı değildir.
    if (letters.length < line.replace(/\s/g, '').length * 0.6) continue;
    const f = foldText(line);
    if (hasAny(f, MERCHANT_SKIP) || kindOf(line)) continue;
    return titleCase(line.replace(/\s+/g, ' '), locale).slice(0, 60);
  }
  return '';
}

/** Fiş sonucu: toplam yeterince doğrulanamadıysa `amountUncertain` (kullanıcı uyarılır). */
export type ParsedReceipt = ParsedTransaction & { amountUncertain?: true };

/** Satır yalnızca tutardan (ve para birimi/yıldız/eksi işaretinden) mı oluşuyor? */
function isValueOnly(line: string): boolean {
  if (!moneyIn(line).length) return false;
  const rest = foldText(line.replace(MONEY_RE, ' ')).replace(/tl|try|eur|usd|gbp|[₺€$£*#:+\-x\s]/g, '');
  return rest.length === 0;
}

const cents = (v: number) => Math.round(v * 100);

/**
 * Etiket–tutar eşlemesine güvenmeden toplamı aritmetikle doğrular. Yalnızca fişte ilgili
 * etiketler (nakit + para üstü, ara toplam + indirim) geçiyorsa ve sonuç fişteki en büyük
 * tutarlar arasındaysa sayılır; böylece ürün fiyatları arasındaki tesadüfler elenir.
 * Dönen her öğe: [toplam adayı, puan].
 */
function arithmeticEvidence(lines: readonly string[]): [number, number][] {
  const kinds = new Set(lines.map(kindOf));
  const all = [...new Set(lines.flatMap(moneyIn).map(cents))].sort((a, b) => b - a);
  if (all.length < 3) return [];
  const present = new Set(all);
  const top = new Set(all.slice(0, 3));
  const out: [number, number][] = [];
  const seen = new Set<string>();
  const push = (c: number, points: number, tag: string) => {
    if (seen.has(`${tag}:${c}`)) return;
    seen.add(`${tag}:${c}`);
    out.push([c / 100, points]);
  };

  if (kinds.has('cash') && kinds.has('change')) {
    // nakit ≥ toplam, para üstü < toplam; toplam fişin en büyük üç tutarından biri.
    for (const paid of all) {
      for (const change of all) {
        if (change >= paid) continue;
        const total = paid - change;
        if (total > change && top.has(total) && present.has(total)) push(total, 4, 'cash');
      }
    }
  }
  if (kinds.has('subtotal') && kinds.has('discount')) {
    // ara toplam en büyük iki tutardan biri; indirim ara toplamın yarısından küçük.
    for (const sub of all.slice(0, 2)) {
      for (const disc of all) {
        if (disc <= 0 || disc * 2 >= sub) continue;
        const total = sub - disc;
        if (top.has(total) && present.has(total)) push(total, 3, 'discount');
      }
    }
  }
  return out;
}

/** Türkçe fiş işaretleri: para birimi yazmasa da fiş TL'dir. */
const TR_RECEIPT_RE = /\btopkdv\b|\bkdv\b|\bfis no\b|e-?arsiv|\bettn\b|\bvkn\b|\btckn\b|para ustu|\bara top|\bnakit\b|\btoplam\b/;

/**
 * Toplamı seçer. Kanıtlar puanlanır:
 *  - Etiket ile tutar aynı satırda (en güçlü), ya da etiket sütunu ile tutar sütunu sırayla
 *    eşlendi (OCR sütunları ayrı blok verir).
 *  - Aritmetik: nakit − para üstü, ara toplam − indirim (+ vergi), kart ödemesi.
 * En çok puanı alan tutar seçilir; tek ve zayıf kanıta dayanıyorsa ya da bir başka adayla
 * çelişiyorsa "emin değil" işaretlenir.
 */
function pickAmount(lines: readonly string[]): { amount?: number; uncertain: boolean } {
  type Labeled = { kind: LineKind; value: number; strength: number };
  const labeled: Labeled[] = [];
  const used = new Set<number>();

  // 1) Aynı satırdaki etiket + tutar.
  lines.forEach((line, i) => {
    const kind = kindOf(line);
    const vals = moneyIn(line);
    if (kind && vals.length) {
      labeled.push({ kind, value: vals[vals.length - 1], strength: 3 });
      used.add(i);
    }
  });

  // 2) Sütun eşleme: ardışık "yalnız etiket" satırları ile hemen önceki/sonraki ardışık
  //    "yalnız tutar" satırları sırayla eşlenir. Sayılar tutmazsa eşleme zayıf sayılır.
  const labelOnly = (i: number) => !used.has(i) && kindOf(lines[i]) !== null && !moneyIn(lines[i]).length;
  const valueOnly = (i: number) => i >= 0 && i < lines.length && !used.has(i) && isValueOnly(lines[i]);
  let i = 0;
  while (i < lines.length) {
    if (!labelOnly(i)) {
      i++;
      continue;
    }
    const start = i;
    while (i < lines.length && labelOnly(i)) i++;
    const labels = lines.slice(start, i).map((l) => kindOf(l)!);
    let after = i;
    while (valueOnly(after)) after++;
    let before = start - 1;
    while (valueOnly(before)) before--;
    const nAfter = after - i;
    const nBefore = start - 1 - before;
    const useAfter = nAfter === labels.length || (nAfter > 0 && nBefore !== labels.length);
    const vStart = useAfter ? i : before + 1;
    const n = useAfter ? nAfter : nBefore;
    if (!n) continue;
    const exact = n === labels.length;
    labels.forEach((kind, k) => {
      if (k >= n) return;
      const v = moneyIn(lines[vStart + k]);
      labeled.push({ kind, value: v[v.length - 1], strength: exact ? 2 : 1 });
      used.add(vStart + k);
    });
    if (useAfter) i = after;
  }

  const lastOf = (kind: LineKind) => {
    const list = labeled.filter((l) => l.kind === kind);
    return list.length ? list.reduce((a, b) => (b.strength >= a.strength ? b : a)) : undefined;
  };
  const score = new Map<number, { points: number; sources: number }>();
  const add = (value: number | undefined, points: number) => {
    if (value == null || !(value > 0)) return;
    const c = cents(value);
    const cur = score.get(c) ?? { points: 0, sources: 0 };
    score.set(c, { points: cur.points + points, sources: cur.sources + 1 });
  };

  const grand = lastOf('grand');
  const total = lastOf('total');
  add(grand?.value, grand ? 2 + grand.strength : 0);
  add(total?.value, total ? 1 + total.strength : 0);

  const cash = lastOf('cash');
  const change = lastOf('change');
  if (cash && change && cash.value > change.value) add((cents(cash.value) - cents(change.value)) / 100, 4);
  const card = lastOf('card');
  if (card) add(card.value, 2);
  const sub = lastOf('subtotal');
  const disc = lastOf('discount');
  const tax = lastOf('tax');
  if (sub && disc && sub.value > disc.value) {
    const net = cents(sub.value) - cents(disc.value);
    add(net / 100, 3);
    if (tax) add((net + cents(tax.value)) / 100, 2);
  } else if (sub && tax) {
    add((cents(sub.value) + cents(tax.value)) / 100, 2);
  }

  // 3) Sıradan bağımsız aritmetik: OCR blokları karışık sırada gelebilir (yan çekilmiş fiş,
  //    ayrı etiket/tutar sütunları). Fişte ilgili etiketler varsa, tutarlar arasında
  //    "nakit − para üstü = toplam" ve "ara toplam − indirim = toplam" ilişkisi aranır.
  for (const [value, points] of arithmeticEvidence(lines)) add(value, points);

  const ranked = [...score.entries()].sort((a, b) => b[1].points - a[1].points);
  if (ranked.length) {
    const [bestC, best] = ranked[0];
    const runnerUp = ranked[1]?.[1].points ?? 0;
    const confirmed = best.sources >= 2 || (best.points >= 5 && runnerUp === 0);
    return { amount: bestC / 100, uncertain: !confirmed || runnerUp >= best.points - 1 };
  }

  // Yedek: türü belli satırlar dışındaki en büyük tutar. Kanıt yok → her zaman "emin değil".
  const rest = lines.flatMap((l, k) => (used.has(k) || kindOf(l) ? [] : moneyIn(l)));
  return rest.length ? { amount: Math.max(...rest), uncertain: true } : { uncertain: false };
}

export function parseReceiptText(
  blocks: readonly string[],
  ctx: ReceiptContext
): ParsedReceipt {
  const lines = blocks
    .flatMap((b) => b.split(/\r?\n/))
    .map((l) => l.trim())
    .filter(Boolean);

  const { amount, uncertain } = pickAmount(lines);
  let date: string | undefined;
  for (const l of lines) {
    const d = dateIn(l, ctx.locale);
    if (d && d <= ctx.today) {
      date = d;
      break;
    }
  }

  const out: ParsedReceipt = { kind: 'expense', note: merchantIn(lines, ctx.locale) };
  if (amount != null) out.amount = amount;
  if (amount != null && uncertain) out.amountUncertain = true;
  if (date) out.date = date;
  const currency = currencyIn(lines.join(' '));
  if (currency) out.currency = currency;
  return out;
}
