import { SUPPORTED_CURRENCIES } from '@/lib/currencies';
import { foldText, type ParsedTransaction } from '@/lib/textParse';
import type { Currency } from '@/types';

/**
 * Fiş metni (cihaz içi OCR çıktısı) → tutar, tarih, işyeri, para birimi. Kural tabanlı, saf ve
 * hızlı; ağ kullanmaz. Sonuç yalnızca formu ön doldurur, kullanıcı kaydetmeden önce görür.
 *
 * OCR blokları uzamsal olarak keyfi sırada gelir: etiketler ("TOPLAM") ile tutarlar çoğu zaman
 * ayrı bloklardadır, ürün satırları araya karışır ve karakter hataları olur ('*' yerine '+'/'t',
 * O↔0, l↔1). Bu yüzden toplam, satır konumundan çok kanıtla seçilir: etiket–tutar eşleşmesi,
 * aritmetik tutarlılık (nakit − para üstü, ara toplam − indirim + vergi + bahşiş, ürünlerin
 * toplamı, kart tutarı) ve makullük (toplam ürün fiyatlarından küçük olamaz).
 */

export type ReceiptContext = {
  locale: 'tr' | 'en';
  /** Kullanıcının yerel bugünü, 'YYYY-MM-DD'. */
  today: string;
};

/** Fiş sonucu: toplam yeterince doğrulanamadıysa `amountUncertain` (kullanıcı uyarılır). */
export type ParsedReceipt = ParsedTransaction & { amountUncertain?: true };

/** Katlanmış metin: küçük harf, Türkçe ve diğer aksanlar atılmış (ß → ss). */
function fold(s: string): string {
  return foldText(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
}

// ---------------------------------------------------------------------------------------------
// Satır türleri
// ---------------------------------------------------------------------------------------------

/**
 * Fiş satırı türleri. Sınıflandırma katlanmış metinle ve SIRAYLA yapılır: "ara toplam",
 * "toplam kdv", "toplam puan" gibi satırlar "toplam" sanılmasın diye özel türler önce denenir.
 * TR kuralları önceliklidir; EN/DE/FR/IT/ES/NL karşılıkları aynı türlere eklenmiştir.
 */
type LineKind =
  | 'grand'
  | 'total'
  | 'subtotal'
  | 'discount'
  | 'tip'
  | 'tax'
  | 'cash'
  | 'card'
  | 'change'
  | 'ignore';

const KIND_RULES: readonly [LineKind, RegExp][] = [
  [
    'change',
    /para ?ustu|\bustu\b|\bchange\b|\brendu|\bmonnaie\b|ruckgeld|wechselgeld|\bresto\b|\bcambio\b|\bvuelto\b|wisselgeld|\bterug\b/,
  ],
  // Toplam sayılmayacak tutarlar: puan/sadakat, taksit tutarı, döviz kuru, limit, kurumun
  // ödediği ilaç payı, birim fiyat, vergi dairesi/numarası, KDV matrahı. ("KURU FASULYE" ürün,
  // "TAKSİTLİ SATIŞ TUTARI" toplamdır.)
  [
    'ignore',
    /\bpuan|\bpoints?\b|\bpunkte\b|kazanc|\bbakiye|\bonceki|\bkalan\b|\blimit|taksit (sayisi|tutari|adedi)|\d\s*(x\s*)?taksit|taksit\s*:|installment|\bkur\b|(usd|eur|euro|dolar|doviz|gbp|sterlin) kuru|exchange rate|kurum payi|sgk payi|kurumca|ilac bedeli|recete (bedeli|tutari)|birim fiyat|unit price|litre fiyat|prix unit|prezzo unit|precio unit|vergi (dairesi|no)|\bv\.? ?d\.?:|matrah/,
  ],
  [
    'subtotal',
    /ara ?toplam|\bara top\b|\bsub ?-?total|mal hizmet (toplam|tutar)|zwischensumme|sous ?-?total|\bsubtotale\b|subtotaal|total ht\b|kdv haric/,
  ],
  [
    'discount',
    /indirim|iskonto|\bdiscount|kampanya|promosyon|\bkupon|\bcoupon|\bsavings?\b|\bsaved\b|rabatt|nachlass|\bremise|reduction|\bsconto|descuento|\bdto\b|korting|\bpromo/,
  ],
  [
    'tip',
    /bahsis|\btips?\b|gratuity|trinkgeld|pourboire|\bmancia|\bpropina|\bfooi|servis (ucreti|bedeli)|service charge|\bcoperto\b|\bservizio\b|\bservicio\b|bedienung/,
  ],
  // "Vergiler dahil toplam" bir genel toplamdır; vergi satırı sanılmasın.
  [
    'grand',
    /genel toplam|grand total|amount due|balance due|total due|amount payable|total to pay|odenecek|vergiler dahil|kdv dahil|\bnet total|zu zahlen|total ttc|net a payer|\ba payer\b|totale complessivo|total a pagar|importe total|te betalen/,
  ],
  [
    'tax',
    /\bkdv|topkdv|\bvat\b|\btax\b|\bgst\b|\bhst\b|\bpst\b|\botv\b|vergi|\bmwst|\bust\b|\bsteuer|\btva\b|\biva\b|\bbtw\b|\bigic\b/,
  ],
  [
    'cash',
    /\bnakit|\bcash\b|tendered|\bpesin|^bar\b|geg\.? ?bar|\bbar ?eur\b|\bgegeben|\bespeces\b|\bcontanti?\b|\befectivo\b|\bcontant\b|\bkontant/,
  ],
  [
    'card',
    /\bkart(i|la)?\b|\bcard\b|\bvisa\b|master ?card|\bamex\b|\bmaestro\b|\bbanka\b|\bdebit|\bcredit|\bkredi\b|\bpos\b|temassiz|contactless|girocard|\bec\b|\bkarte\b|\bcb\b|\bcarte\b|\bcarta\b|\btarjeta\b|\bpin\b|bancomat|bancontact/,
  ],
  [
    'total',
    /toplam|\btotal\b|\btutar|\bamount\b|\bsumme\b|\btotale\b|\btotaal\b|\bimporte\b|\bmontant\b|\bbedrag\b|\bbetrag\b|\bgesamt|\bbalance\b|\bucreti?\b|\bfare\b/,
  ],
];

/** Tablo başlığı ("Miktar Birim Fiyat KDV Oranı ...", "Netto Steuer Brutto"): tür taşımaz. */
const HEADER_RE =
  /\b(miktar|oran|orani|qty|quantity|brutto|netto|gross|cuota|base|rate|aciklama|description)\b/;

function kindOfFolded(f: string): LineKind | null {
  for (const [kind, re] of KIND_RULES) if (re.test(f)) return kind;
  return null;
}

/** OCR'nin harf yerine okuduğu rakamlar ("T0PLAM", "NAK1T") yalnız harf–rakam karışık sözcüklerde düzeltilir. */
const MIXED_WORD_RE = /\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*[015])[a-z0-9]+\b/g;

function kindOf(f: string, hasMoney: boolean): LineKind | null {
  if (!hasMoney && HEADER_RE.test(f)) return null;
  const k = kindOfFolded(f);
  if (k) return k;
  for (const one of ['i', 'l']) {
    const g = f.replace(MIXED_WORD_RE, (w) =>
      w.replace(/0/g, 'o').replace(/1/g, one).replace(/5/g, 's')
    );
    if (g !== f) {
      const k2 = kindOfFolded(g);
      if (k2) return k2;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Tutarlar
// ---------------------------------------------------------------------------------------------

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

/** Tutar sanılmasın diye önce silinen tarih ve saatler ("05.12.2026", "14:32", "SAAT 14.32"). */
const DATE_TIME_RE =
  /\b20\d{2}[-./]\d{1,2}[-./]\d{1,2}\b|\b\d{1,2}[./-]\d{1,2}[./-](?:\d{4}|\d{2})\b|\b\d{1,2}:\d{2}(?::\d{2})?\b/g;
const DOT_TIME_RE = /\b(saat|time|zeit|uhrzeit|heure|ora|hora|tijd)\b\s*:?\s*\d{1,2}\.\d{2}\b/gi;

/**
 * Sayı içindeki OCR karışıklıkları: O/o → 0, l/I/| → 1, S → 5 (en az iki gerçek rakam varsa).
 * Önündeki 't' de '*' yerine okunmuş olabilir ("t12,5O").
 */
const OCR_NUM_RE =
  /(^|[^\p{L}\d]|\b[tT])([\dOoIlS|]{1,7}(?:[.,][\dOoIlS]{3})*[.,][\dOoIlS]{2})(?![\p{L}\d])/gu;

function fixDigits(s: string): string {
  return s.replace(OCR_NUM_RE, (all, pre: string, num: string) =>
    (num.match(/\d/g)?.length ?? 0) >= 2 && /[OoIlS|]/.test(num)
      ? pre + num.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5')
      : all
  );
}

/**
 * Para tutarı: tam 2 ondalık hane, binlik ayraçlı ya da ayraçsız; önünde/arkasında eksi olabilir.
 * Yüzdeler ("%20,00", "19,00 %") ve 3 haneli miktarlar ("45,230 LT") eşleşmez.
 */
const MONEY_RE = /(^|[^\d.,])(-\s?)?(\d{1,3}(?:[.,]\d{3})+|\d+)[.,](\d{2})(?![\d%]|\s%|[.,]\d)(\s?-(?!\s?\d))?/g;
/** Tutardan sonra gelen miktar birimi: "1,25 KG", "2,00 x", "0,33 L". */
const QTY_AFTER_RE = /^\s?(x|×|adet|ad|kgs?|gr|g|lt|ltr|l|ml|cl|lbs?|oz|pcs|pc|stk|st|ea|each|li|lu)(?![a-z])/;
/** Birim fiyat: "3 X 8,00", "1,245 KG X 59,90", "2 @ 1.99", "44,85 TL/LT", "0.58 /lb". */
const UNIT_BEFORE_RE = /(\d\s*[a-z]{0,3}\.?\s*[x×]|@)\s*\*?\s*$/;
const UNIT_AFTER_RE = /^\s?(tl|eur|usd|€|\$|£)?\s?\/\s?[a-z]/;

type Tok = { c: number; neg: boolean; unit: boolean };

type Line = {
  raw: string;
  f: string;
  block: number;
  kind: LineKind | null;
  toks: Tok[];
  /** Satır yalnızca tutardan (ve para birimi/yıldız/eksi işaretinden) mı oluşuyor? */
  valueOnly: boolean;
  /** KDV dökümü satırı ("%20 200,00 40,00", "A 19,0% 1,71 0,33 2,04"): toplam adayı değil. */
  taxRow: boolean;
};

function analyzeLine(raw: string, block: number): Line {
  const s = fixDigits(raw.replace(DOT_TIME_RE, ' ').replace(DATE_TIME_RE, ' '));
  const toks: Tok[] = [];
  let rest = '';
  let last = 0;
  for (const m of s.matchAll(MONEY_RE)) {
    const start = m.index! + m[1].length;
    const end = m.index! + m[0].length;
    const before = fold(s.slice(0, start));
    const after = fold(s.slice(end));
    rest += s.slice(last, start) + ' ';
    last = end;
    if (/%\s?$/.test(before) || QTY_AFTER_RE.test(after)) continue;
    const c = Number(m[3].replace(/[.,]/g, '')) * 100 + Number(m[4]);
    toks.push({
      c: c < 1_000_000_000 ? c : 0,
      neg: !!(m[2] || m[5]),
      unit: UNIT_BEFORE_RE.test(before) || UNIT_AFTER_RE.test(after),
    });
  }
  rest += s.slice(last);
  const f = fold(raw);
  const residue = fold(rest).replace(/\b(tl|try|eur|usd|gbp|chf)\b|[₺€$£*#:+\-=()\s]/g, '');
  const letters = raw.replace(/[^\p{L}]/gu, '').length;
  const taxRow = toks.length >= 2 && /%/.test(raw) && letters <= 3;
  return {
    raw,
    f,
    block,
    kind: taxRow ? 'tax' : kindOf(f, toks.length > 0),
    toks,
    valueOnly: toks.length > 0 && residue.length <= 1,
    taxRow,
  };
}

/** Satırın asıl tutarı: birim fiyat olmayan son tutar (ürün satırında satır toplamı). */
function mainTok(l: Line): Tok | undefined {
  for (let i = l.toks.length - 1; i >= 0; i--) if (!l.toks[i].unit && l.toks[i].c > 0) return l.toks[i];
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Toplam seçimi
// ---------------------------------------------------------------------------------------------

type Labeled = { kind: LineKind; c: number; strength: number };

type Pairing = {
  labeled: Labeled[];
  /** Kesin eşlenen satırlar: etiketli tutar satırları ve etiketine bağlanan tutar satırları. */
  used: Set<number>;
  /** Zayıf eşlenen tutar satırları: etiketi tahmindir, tutar havuzunda da kalır. */
  weak: Set<number>;
  /** İki sütunlu bloklarda ürün adına eşlenen tutarlar (iade/indirim eksi, kuruş). */
  items: number[];
};

/**
 * Etiketleri tutarlara bağlar. Güç: 3 = aynı satır, 2 = sütunlar birebir eşlendi (aynı blokta
 * ya da çok satırlı sütunlar), 1 = tahmin (tek satırlık ayrı bloklar, sayısı tutmayan sütunlar).
 */
function labelValues(lines: readonly Line[]): Pairing {
  const labeled: Labeled[] = [];
  const used = new Set<number>();
  const weak = new Set<number>();
  const items: number[] = [];
  const taken = (i: number) => used.has(i) || weak.has(i);
  const pair = (kind: LineKind | null, vi: number, strength: number) => {
    const t = mainTok(lines[vi]);
    if (kind) {
      if (t) labeled.push({ kind, c: t.c, strength });
      (strength >= 2 ? used : weak).add(vi);
    } else {
      // Ürün adına bağlanan tutar üründür (zayıf eşlemede de ürün toplamına girer).
      if (t) items.push(t.neg ? -t.c : t.c);
      used.add(vi);
    }
  };

  // 1) Aynı satırdaki etiket + tutar. KDV döküm satırları yalnızca dışlanır.
  lines.forEach((l, i) => {
    if (!l.toks.length || !l.kind) return;
    used.add(i);
    const t = mainTok(l);
    if (t && !l.taxRow) labeled.push({ kind: l.kind, c: t.c, strength: 3 });
  });

  const textOnly = (i: number) => !taken(i) && !lines[i].toks.length;
  const labelOnly = (i: number) => textOnly(i) && lines[i].kind !== null;
  const valueOnly = (i: number) => i >= 0 && i < lines.length && !taken(i) && lines[i].valueOnly;

  // 2) İki sütunlu bloklar: OCR sol sütunu (ürün adları + etiketler) ve sağ sütunu (tutarlar)
  //    ayrı bloklar olarak, araya başka bloklar girmiş hâlde verebilir. Satır sayısı tutan tek
  //    metin bloğu varsa satır satır eşlenir; metin bloğunun başında tutarsız 1–3 başlık
  //    satırı olabilir (o zaman eşleme zayıftır).
  const zippable = (tb: readonly number[], vb: readonly number[], maxOff: number) => {
    const off = tb.length - vb.length;
    return (
      off >= 0 &&
      off <= maxOff &&
      tb.every(textOnly) &&
      vb.every(valueOnly) &&
      tb.slice(off).some((i) => lines[i].kind) &&
      !tb.slice(0, off).some((i) => lines[i].kind)
    );
  };
  const zip = (tb: readonly number[], vb: readonly number[], strength: number) => {
    const off = tb.length - vb.length;
    vb.forEach((vi, k) => {
      used.add(tb[off + k]);
      pair(lines[tb[off + k]].kind, vi, strength);
    });
  };
  const blocks = new Map<number, number[]>();
  lines.forEach((l, i) => blocks.set(l.block, [...(blocks.get(l.block) ?? []), i]));
  const groups = [...blocks.values()];
  for (const vb of groups) {
    if (vb.length < 2 || !vb.every(valueOnly)) continue;
    const cands = groups.filter((tb) => zippable(tb, vb, 3));
    if (cands.length === 1) zip(cands[0], vb, cands[0].length === vb.length ? 2 : 1);
  }
  // 2b) Aynı düzen tek satırlık bloklarla: okuma sırasında art arda bir metin dizisi ve hemen
  //     ardından bir tutar dizisi. Dizi sınırları belirsiz olduğundan eşleme zayıftır.
  const range = (a: number, b: number) => Array.from({ length: b - a }, (_, k) => a + k);
  for (let k = 0; k < lines.length; ) {
    if (!textOnly(k)) {
      k++;
      continue;
    }
    const t0 = k;
    while (k < lines.length && textOnly(k)) k++;
    const v0 = k;
    while (valueOnly(k)) k++;
    const tb = range(t0, v0);
    const vb = range(v0, k);
    if (vb.length >= 2 && zippable(tb, vb, Infinity)) zip(tb, vb, 1);
  }

  // 3) Sütun eşleme: ardışık "yalnız etiket" satırları ile hemen önceki/sonraki ardışık
  //    "yalnız tutar" satırları sırayla eşlenir.
  let i = 0;
  while (i < lines.length) {
    if (!labelOnly(i)) {
      i++;
      continue;
    }
    const start = i;
    while (i < lines.length && labelOnly(i)) i++;
    const n = i - start;
    let after = i;
    while (valueOnly(after)) after++;
    let before = start - 1;
    while (valueOnly(before)) before--;
    const nAfter = after - i;
    const nBefore = start - 1 - before;
    const useAfter = nAfter === n || (nAfter > 0 && nBefore !== n);
    const vStart = useAfter ? i : before + 1;
    const nv = useAfter ? nAfter : nBefore;
    if (!nv) continue;
    // Birebir ve güvenilir: etiketler tek blokta, tutarlar tek blokta (ya da aynı blokta).
    // Tek satırlık ayrı bloklar arasındaki komşuluk yalnızca tahmindir.
    const sameBlock = (a: number, len: number) =>
      lines.slice(a, a + len).every((l) => l.block === lines[a].block);
    const exact =
      nv === n &&
      sameBlock(start, n) &&
      sameBlock(vStart, nv) &&
      (n >= 2 || lines[start].block === lines[vStart].block);
    for (let k = 0; k < Math.min(n, nv); k++) {
      used.add(start + k);
      pair(lines[start + k].kind, vStart + k, exact ? 2 : 1);
    }
    if (useAfter) i = after;
  }
  return { labeled, used, weak, items };
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * Toplamı seçer. Her aday tutar için kanıtlar ayrı "ilişki" olarak puanlanır (aynı ilişki iki
 * kez sayılmaz):
 *  - grand/total: genel toplam / toplam etiketi (aynı satır en güçlü).
 *  - cash: nakit − para üstü; sub: ara toplam − indirim (+ vergi) (+ bahşiş/servis);
 *    items: ürün satırlarının toplamı (± indirim, vergi, bahşiş); card: kart ödemesi;
 *    repeat: en büyük tutarlardan biri iki kez yazılmış (TOPLAM ve KART/NAKİT).
 * En çok puanı alan seçilir. Tek ve zayıf kanıta dayanıyorsa, yakın bir rakibi varsa ya da
 * açıklanamayan daha büyük bir ürün tutarı varsa "emin değil" işaretlenir.
 */
function pickAmount(lines: readonly Line[]): { amount?: number; uncertain: boolean } {
  const { labeled, used, weak, items } = labelValues(lines);
  const of = (k: LineKind) => labeled.filter((l) => l.kind === k);
  const kinds = new Set(lines.map((l) => l.kind));

  // Tutar havuzu: puan/taksit/birim fiyat ve KDV dökümü dışındaki tüm pozitif tutarlar.
  const present = new Set<number>();
  const count = new Map<number, number>();
  const negVals: number[] = [];
  /** Ürün tutarları: etiketsiz satırlar + iki sütunlu eşlemede ürün adına bağlananlar. */
  const itemVals = [...items];
  /** Zayıf (tahmini) eşlenen tutarlar: etiket yanlışsa bunlar da ürün olabilir. */
  const weakVals: number[] = [];
  /** Etiketi kesin olmayan tüm tutarlar (ürünler + zayıf eşlenenler). */
  const loose = items.filter((v) => v > 0);
  lines.forEach((l, i) => {
    if (l.kind === 'ignore' || l.taxRow) return;
    for (const t of l.toks) {
      if (t.unit || !(t.c > 0)) continue;
      if (t.neg) negVals.push(t.c);
      else {
        present.add(t.c);
        count.set(t.c, (count.get(t.c) ?? 0) + 1);
      }
    }
    if (used.has(i) || l.kind) return;
    for (const t of l.toks) if (!t.unit && !t.neg && t.c > 0) loose.push(t.c);
    const t = mainTok(l);
    if (t) (weak.has(i) ? weakVals : itemVals).push(t.neg ? -t.c : t.c);
  });
  const itemSet = new Set(itemVals.filter((v) => v > 0));
  // Yalnızca vergi/indirim/para üstü/bahşiş olarak kesin geçen tutarlar toplam adayı olamaz.
  const major = new Set(loose);
  for (const l of labeled) {
    if (l.strength < 3 || !['tax', 'discount', 'change', 'tip'].includes(l.kind)) major.add(l.c);
  }
  const vals = [...present].sort((a, b) => b - a);
  const majors = vals.filter((v) => major.has(v));
  const top3 = new Set(majors.slice(0, 3));

  const ev = new Map<number, Map<string, number>>();
  const ops = new Map<number, Set<number>>();
  const add = (c: number, rel: string, pts: number, operands: readonly number[] = []) => {
    if (!(c > 0)) return;
    const m = ev.get(c) ?? new Map<string, number>();
    m.set(rel, Math.max(m.get(rel) ?? 0, pts));
    ev.set(c, m);
    const o = ops.get(c) ?? new Set<number>();
    for (const x of operands) o.add(x);
    ops.set(c, o);
  };

  // Etiketler.
  // Tahmini (güç 1) eşlemeler ayrı ilişki adıyla ('~') tutulur: puan alır ama tek başına
  // ikinci bir bağımsız kanıt sayılmaz.
  const rel = (name: string, l: Labeled) => (l.strength >= 2 ? name : `${name}~`);
  for (const g of of('grand')) add(g.c, rel('grand', g), 3 + g.strength);
  const totals = of('total');
  const maxTotal = Math.max(0, ...totals.map((t) => t.c));
  const manyTotals = new Set(totals.map((t) => t.c)).size > 1;
  // Birden çok "toplam" (ürün grubu ara toplamı vb.): en büyüğü genel toplamdır.
  for (const t of totals) {
    add(t.c, rel('total', t), 1 + t.strength + (manyTotals && t.c === maxTotal ? 1 : 0));
  }
  for (const k of of('card')) add(k.c, rel('card', k), k.strength >= 2 ? 2 : 1);

  // Aynı aritmetik üçlü (sonuç, a, b) iki ilişki olarak sayılmasın.
  const triples = new Set<string>();
  const triple = (t: number, a: number, b: number) => `${t}|${a}|${b}`;

  // Nakit − para üstü (etiketli). Eşleme tahminse sonuç fişte yazılı olmalı.
  const cash = of('cash');
  const change = of('change');
  for (const p of cash) {
    for (const ch of change) {
      const t = p.c - ch.c;
      const sure = p.strength >= 2 && ch.strength >= 2;
      if (t > 0 && (sure || present.has(t))) {
        add(t, 'cash', sure ? 4 : 2, [p.c, ch.c]);
        triples.add(triple(t, p.c, ch.c));
      }
    }
  }
  if (!change.length) for (const p of cash) if (p.strength >= 2) add(p.c, 'paid', 1);
  // OCR satırlardan birini kaçırabilir. Para üstü okunamadıysa: nakit − toplam fişte yazılı küçük
  // bir tutarsa o para üstüdür (746,75 + 3,25 = 750 nakit). Nakit etiketi okunamadıysa: toplam +
  // para üstü fişte yazılıysa o tutar nakittir. Her iki durumda toplam doğrulanır; ödenen tutar
  // (nakit) aşağıda "ürün toplamı" sayılmaz.
  const paidVals = new Set(cash.map((l) => l.c));
  for (const t of totals) {
    if (!change.length) {
      for (const p of cash) {
        const d = p.c - t.c;
        if (d > 0 && d < t.c && present.has(d)) add(t.c, 'cash~', 2, [p.c, d]);
      }
    }
    if (!cash.length) {
      for (const ch of change) {
        const p = t.c + ch.c;
        if (ch.c < t.c && present.has(p)) {
          add(t.c, 'cash~', 2, [p, ch.c]);
          paidVals.add(p);
        }
      }
    }
  }

  // Ara toplam − indirim (+ vergi) (+ bahşiş/servis) (etiketli). Sonuç fişte yazıyorsa sayılır.
  // Bahşiş/servis satırı tutarlıysa ödenen toplam onu içerir.
  const discounts = of('discount').map((l) => l.c);
  const D = sum(discounts);
  const taxes = of('tax').map((l) => l.c);
  const Tip = sum(of('tip').map((l) => l.c));
  const adjs = new Set<number>();
  for (const d of new Set([0, D])) {
    for (const t of new Set([0, sum(taxes), Math.max(0, ...taxes)])) adjs.add(t + Tip - d);
  }
  for (const s of of('subtotal')) {
    for (const a of adjs) {
      if (a === 0 || !present.has(s.c + a)) continue;
      add(s.c + a, 'sub', s.strength >= 2 ? 3 : 2, [s.c]);
      if (a < 0) triples.add(triple(s.c + a, s.c, -a));
    }
  }

  // Sıradan bağımsız aritmetik: etiketler ve tutarlar ayrı, karışık bloklarda olabilir. Fişte
  // ilgili etiketler geçiyorsa en büyük tutarlar arasında "a − b = toplam" (nakit − para üstü,
  // ara toplam − indirim) aranır. Farklı iki üçlü aynı toplamı veriyorsa kanıt güçlenir.
  //  - nakit − para üstü: nakit en büyük üç tutardan biri, para üstü herhangi bir tutar;
  //  - ara toplam − indirim: indirim eksi yazılmış ya da etiketli tutarlardan (yoksa herhangi).
  // Zincirde (nakit → toplam → ara toplam) ilk terimi başka bir farkın sonucu olan tanık
  // türetilmiştir ("toplam − vergi = ara toplam" toplam sanılmasın), sayılmaz.
  // Para üstü satırı varsa ödeme nakittir; nakit etiketi OCR'da kaçmış olsa da fark aranır.
  const cashKinds = kinds.has('change');
  const subKinds = kinds.has('subtotal');
  const minuends = new Set<number>();
  const marked = [...new Set([...negVals, ...discounts])];
  const discPool = marked.length ? marked : kinds.has('discount') ? vals : [];
  const found: [number, number, number][] = [];
  if (cashKinds) {
    // Para üstü toplamdan büyük olabilir (50'lik banknotla 7,52 ödeme): toplam ya da para
    // üstünden biri en büyük tutarlar arasında olmalı.
    for (const a of majors.slice(0, 3)) {
      for (const b of vals) {
        if (b < a && present.has(a - b) && (top3.has(a - b) || top3.has(b))) found.push([a - b, a, b]);
      }
    }
  }
  if (subKinds) {
    for (const a of majors.slice(0, 2)) {
      for (const b of discPool) if (b * 2 < a && top3.has(a - b)) found.push([a - b, a, b]);
    }
  }
  const results = new Set(found.map(([t]) => t));
  const witnesses = new Map<number, Set<string>>();
  for (const [t, a, b] of found) {
    if (results.has(a)) continue;
    minuends.add(a);
    const key = triple(t, a, b);
    if (triples.has(key)) continue;
    witnesses.set(t, (witnesses.get(t) ?? new Set()).add(key));
    add(t, 'diff', t >= b ? 3 : 2, [a, b]);
  }
  for (const [t, w] of witnesses) if (w.size >= 2) add(t, 'diff2', 2);

  // "Ara toplam (− indirim) + vergi = toplam". Nakitli fişte "toplam + para üstü = nakit" ile
  // karışmasın diye sonuç fişin en büyük tutarı olamaz.
  if (subKinds && kinds.has('tax')) {
    const ds = [0, ...marked];
    for (const a of majors.slice(0, 4)) {
      for (const d of ds) {
        if (d * 2 >= a) continue;
        for (const tx of vals) {
          const t = a - d + tx;
          if (tx * 3 < a && t !== a && top3.has(t) && !minuends.has(t) && !(cashKinds && t === majors[0])) {
            add(t, 'sum', 2, [a]);
          }
        }
      }
    }
  }

  // Ürünlerin toplamı: ürün tutarları (iade/indirim eksi) toplama eşit mi? Toplam etiketsiz
  // yazılmışsa kendisi de listededir (kopyaları düşülür). Vergi etiketi bağlanamadıysa vergi
  // tutarı da ürün sanılmış olabilir: tek bir küçük tutar dışarıda bırakılarak da denenir.
  // Zayıf eşlenen tutarlar (etiketi tahmin) bir kez ürün sayılarak da denenir. Fişin en büyük
  // tutarı bir farkın ilk terimiyse (nakit = toplam + para üstü) ürün toplamı sayılmaz.
  const labeledTotal = new Set([...totals, ...of('grand')].map((l) => l.c));
  const taxUnbound = kinds.has('tax') && !of('tax').some((l) => l.strength >= 2);
  const variants = weakVals.length ? [itemVals, [...itemVals, ...weakVals]] : [itemVals];
  for (const list of variants) {
    const S = sum(list);
    const inList = new Map<number, number>();
    for (const v of list) inList.set(v, (inList.get(v) ?? 0) + 1);
    for (const c of present) {
      if (c === majors[0] && minuends.has(c)) continue;
      // Nakit tutarı, içinde etiketli toplam olan bir "ürün toplamı" değildir: nakit = toplam + para üstü.
      if (paidVals.has(c) && [...labeledTotal].some((t) => t < c && inList.has(t))) continue;
      // Toplamın kendisi (etiketsiz yazılmış kopyaları) ürün değildir.
      const k = inList.get(c) ?? 0;
      const base = S - k * c;
      const n = list.length - k;
      if (base <= 0 || n < 1 || (n < 2 && !labeledTotal.has(c))) continue;
      for (const a of adjs) {
        // Dışarıda bırakılan tutar x: base − x + a = c.
        const x = base + a - c;
        if (x !== 0 && !(taxUnbound && x > 0 && x * 3 < c && inList.has(x))) continue;
        add(c, 'items', 3, list.filter((v) => v !== c && v !== x).map(Math.abs));
      }
    }
  }

  // Ödeme satırı varken en büyük tutarlardan biri iki kez yazılmışsa (TOPLAM ve KART) o toplamdır.
  // Birden çok büyük tutar tekrarlanıyorsa (tek ürünlü fişte ürün = ara toplam) kanıt belirsizdir.
  if (kinds.has('card') || kinds.has('cash') || kinds.has('total') || kinds.has('grand')) {
    const reps = majors.slice(0, 3).filter((c) => (count.get(c) ?? 0) >= 2 && !minuends.has(c));
    for (const c of reps) add(c, reps.length > 1 ? 'repeat~' : 'repeat', reps.length > 1 ? 1 : 2);
  }

  // "TOPLAM" etiketi var ama tutarına bağlanamadı: açıklanmamış en büyük tutara küçük bir destek.
  if ((kinds.has('total') || kinds.has('grand')) && !labeledTotal.size) {
    const explained = new Set([...ops.entries()].flatMap(([c, o]) => [...o].filter((x) => x !== c)));
    const free = loose.filter((v) => !explained.has(v));
    if (free.length) add(Math.max(...free), 'label', 1);
  }

  // Makullük: toplam, açıklanamayan bir ürün tutarından küçük olamaz (sıralamada ceza).
  const itemsDesc = [...itemSet].sort((a, b) => b - a);
  const implausible = (c: number) => {
    for (const v of itemsDesc) {
      if (v <= c) return false;
      if (!ops.get(c)?.has(v)) return true;
    }
    return false;
  };
  const ranked = [...ev.entries()]
    .map(([c, rels]) => {
      const bad = implausible(c);
      return { c, rels, bad, points: sum([...rels.values()]) - (bad ? 2 : 0) };
    })
    .sort((a, b) => b.points - a.points || b.c - a.c);

  if (!ranked.length) {
    // Yedek: türü belli satırlar dışındaki en büyük tutar. Kanıt yok → her zaman "emin değil".
    return loose.length ? { amount: Math.max(...loose) / 100, uncertain: true } : { uncertain: false };
  }
  const best = ranked[0];
  const runner = ranked[1];
  // Tahmini etiket eşlemeleri ('~') yarım kanıttır; etiket desteği ('label') kanıt sayılmaz.
  const sources = sum([...best.rels.keys()].map((k) => (k === 'label' ? 0 : k.endsWith('~') ? 0.5 : 1)));
  const strongLabel = (best.rels.get('grand') ?? 0) >= 6 || (best.rels.get('total') ?? 0) >= 4;
  const confirmed = sources >= 2 || (!runner && (strongLabel || best.points >= 5));
  const close = !!runner && runner.points >= best.points - 1;
  return { amount: best.c / 100, uncertain: !confirmed || close || best.bad };
}

// ---------------------------------------------------------------------------------------------
// Para birimi
// ---------------------------------------------------------------------------------------------

/** Türkçe fiş işaretleri: para birimi yazmasa da fiş TL'dir. */
const TR_RECEIPT_RE =
  /\btopkdv\b|\bkdv\b|\bfis no\b|e-?arsiv|\bettn\b|\bvkn\b|\btckn\b|para ustu|\bara top|\bnakit\b|\btoplam\b/;
/** Avro bölgesi fiş işaretleri (DE/FR/IT/ES/NL). */
const EU_RECEIPT_RE =
  /\bmwst\b|\bsumme\b|ruckgeld|zu zahlen|\bust\b|\btva\b|\bttc\b|\bespeces\b|rendu monnaie|\btotale\b|\biva\b|\bcontanti\b|\befectivo\b|\bbtw\b|\btotaal\b|\bkassenbon\b|scontrino|\bbedrag\b/;

/**
 * Sembolsüz İngilizce fiş işaretleri. ABD: satış vergisi, "TEND", eyalet + posta kodu.
 * Birleşik Krallık: VAT ile birlikte Ltd/PLC, posta kodu ya da "balance due".
 */
const US_RECEIPT_RE =
  /\bsales tax\b|\b(visa|debit|credit|cash|mc|amex|ebt) tend\b|\bchange due\b|\b(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy) \d{5}(-\d{4})?\b|\bsupercenter\b|\bwalmart\b|\bwalgreens\b|\bcvs\b/;
const UK_RECEIPT_RE =
  /\bvat\b[\s\S]*\b(ltd|plc|london|manchester|birmingham|uk|gb)\b|\b(ltd|plc|london|manchester|birmingham|uk|gb)\b[\s\S]*\bvat\b|\b[a-z]{1,2}\d[a-z\d]? \d[a-z]{2}\b|\bbalance due\b|\bvat no\b/;

const SYMBOLS: readonly [RegExp, Currency][] = [
  [/₺/g, 'TRY'],
  [/\bTL\b/gi, 'TRY'],
  [/€/g, 'EUR'],
  [/£/g, 'GBP'],
  [/\$/g, 'USD'],
  [/¥|￥|円/g, 'JPY'],
  [/원/g, 'KRW'],
  [/₹/g, 'INR'],
  [/₩/g, 'KRW'],
  [/₪/g, 'ILS'],
  [/zł/gi, 'PLN'],
  [/Kč/g, 'CZK'],
];
const CODES = SUPPORTED_CURRENCIES.join('|');
/**
 * ISO kodu yalnızca bir tutarın hemen yanında ya da tek başına bir satırda sayılır
 * ("TRY OUR...", adresteki "CAD 12" sayılmaz).
 */
const CODE_RE = new RegExp(
  `\\b(${CODES})\\s?\\*?\\d[\\d.,]*[.,]\\d{2}\\b|\\d[.,]\\d{2}\\s?(${CODES})\\b|^\\s*(${CODES})\\s*$`,
  'gm'
);

function currencyIn(text: string): Currency | undefined {
  const count = new Map<Currency, number>();
  const bump = (c: Currency, n: number) => n && count.set(c, (count.get(c) ?? 0) + n);
  for (const [re, c] of SYMBOLS) bump(c, text.match(re)?.length ?? 0);
  for (const m of text.matchAll(CODE_RE)) bump((m[1] ?? m[2] ?? m[3]) as Currency, 1);
  if (count.size) {
    // Eşitlikte SUPPORTED_CURRENCIES sırası (TRY, USD, EUR, GBP, ...) belirler.
    return [...count.entries()].sort(
      (a, b) =>
        b[1] - a[1] ||
        SUPPORTED_CURRENCIES.indexOf(a[0]) - SUPPORTED_CURRENCIES.indexOf(b[0])
    )[0][0];
  }
  const f = ` ${fold(text)} `;
  // Sembol yok: Türkçe fiş işaretleri varsa TL (ana para birimi EUR olan kullanıcıda bile).
  if (TR_RECEIPT_RE.test(f)) return 'TRY';
  if (EU_RECEIPT_RE.test(f)) return 'EUR';
  if (UK_RECEIPT_RE.test(f)) return 'GBP';
  if (US_RECEIPT_RE.test(f)) return 'USD';
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Tarih
// ---------------------------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');

function validDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Ay adları (TR, EN, DE, FR, IT, ES, NL; katlanmış). Kısaltma bir adın en az 3 harflik başı
 * olmalı: "ARA", "Dec", "déc." tanınır; "MAYONEZ" gibi ürün adları tanınmaz.
 */
const MONTH_NAMES: readonly (readonly string[])[] = [
  'ocak january januar janvier gennaio enero januari',
  'subat february februar fevrier febbraio febrero februari',
  'mart march marz mars marzo maart mrt',
  'nisan april avril aprile abril',
  'mayis may mai maggio mayo mei',
  'haziran june juni juin giugno junio',
  'temmuz july juli juillet luglio julio',
  'agustos august aout agosto augustus',
  'eylul september septembre settembre septiembre',
  'ekim october oktober octobre ottobre octubre',
  'kasim november novembre noviembre',
  'aralik december dezember decembre dicembre diciembre',
].map((s) => s.split(' '));

function monthOf(w: string): number | undefined {
  if (w.length < 3) return undefined;
  const i = MONTH_NAMES.findIndex((names) => names.some((n) => n.startsWith(w)));
  return i < 0 ? undefined : i + 1;
}

const yearOf = (s: string) => (s.length === 2 ? 2000 + +s : +s);

const D_ISO = /\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b/;
const D_NUM = /\b(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})\b/;
const D_DAY_WORD =
  /\b(\d{1,2})(?:\.|st|nd|rd|th)?[\s.-]+(?:de\s+)?([a-z]{3,10})\.?,?[\s.-]+(?:de\s+)?(\d{4}|\d{2})\b(?![.,]\d)/;
const D_WORD_DAY = /\b([a-z]{3,10})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/;

/**
 * Satırdaki fiş tarihi (bugünden sonrası yok sayılır). Noktalı/tireli tarih gün.ay'dır; eğik
 * çizgide ABD bağlamında (EN, dolar ya da para birimi belirsiz) ay/gün önce denenir.
 */
function dateIn(f: string, preferMdy: boolean, today: string): string | null {
  const ok = (d: string | null) => (d && d <= today ? d : null);
  let m = D_ISO.exec(f);
  if (m) return ok(validDate(+m[1], +m[2], +m[3]));
  m = D_NUM.exec(f);
  if (m) {
    const y = yearOf(m[4]);
    const dmy = validDate(y, +m[3], +m[1]);
    const mdy = validDate(y, +m[1], +m[3]);
    return ok(preferMdy && m[2] === '/' ? (mdy ?? dmy) : (dmy ?? mdy));
  }
  m = D_DAY_WORD.exec(f);
  if (m && monthOf(m[2])) return ok(validDate(yearOf(m[3]), monthOf(m[2])!, +m[1]));
  m = D_WORD_DAY.exec(f);
  if (m && monthOf(m[1])) return ok(validDate(+m[3], monthOf(m[1])!, +m[2]));
  return null;
}

// ---------------------------------------------------------------------------------------------
// İşyeri
// ---------------------------------------------------------------------------------------------

/** OCR iskeleti: i/1/| → l, 0 → o ("al01" ve "A1O1" ikisi de "alol" olur). */
const skeleton = (s: string) => s.replace(/[i1|]/g, 'l').replace(/0/g, 'o');
/** Desen iskeleti: '|' burada regex "ya da" işaretidir, dokunulmaz. */
const skeletonPattern = (s: string) => s.replace(/[i1]/g, 'l').replace(/0/g, 'o');

/**
 * Bilinen zincirler. Desenler katlanmış metnin iskeletine uygulanır (desen de iskeletlenir);
 * yaygın sözcük olan adlar (ŞOK ~ "sok." sokak, Total ~ toplam, Onur ~ kasiyer adı, Gratis,
 * Metro, File, Koton, Target, BP) yalnızca satır başında/sonunda ya da alan adıyla tanınır.
 */
const CHAINS: readonly (readonly [string, RegExp])[] = (
  [
    ['A101', String.raw`\ba ?101\b`],
    ['BİM', String.raw`\bbim\b`],
    ['ŞOK', String.raw`\bsok ?market|^sok$`],
    ['Migros', String.raw`\bmigros`],
    ['CarrefourSA', String.raw`\bcarrefour ?sa\b`],
    ['Macrofood', String.raw`\bmacro ?food`],
    ['Metro', String.raw`^metro\b|\bmetro ?(gross?market|cash)`],
    ['File', String.raw`^file( market)?$|\bfile\.com`],
    ['Hakmar', String.raw`\bhakmar\b`],
    ['Onur Market', String.raw`\bonur ?market`],
    ['Bizim Toptan', String.raw`\bbizim ?toptan`],
    ['Gratis', String.raw`^gratis\b|\bgratis\.com`],
    ['Watsons', String.raw`\bwatsons\b`],
    ['Rossmann', String.raw`\brossmann?\b`],
    ['Teknosa', String.raw`\bteknosa\b`],
    ['MediaMarkt', String.raw`\bmedia ?markt\b`],
    ['LC Waikiki', String.raw`\bwaikiki\b`],
    ['DeFacto', String.raw`\bdefacto\b`],
    ['Koton', String.raw`^koton\b|\bkoton\.com|\bkoton magaza`],
    ['Starbucks', String.raw`\bstarbucks\b`],
    ['Burger King', String.raw`\bburger ?king\b`],
    ["McDonald's", String.raw`\bmc ?donald`],
    ['Opet', String.raw`\bopet\b`],
    ['Shell', String.raw`\bshell\b`],
    ['BP', String.raw`^bp\b|\bbp\.com|\bbp petrol`],
    ['Petrol Ofisi', String.raw`\bpetrol ofisi`],
    ['Total', String.raw`\btotal ?energies|^total (oil|istasyon|turkiye)`],
    ['Lidl', String.raw`\blidl\b`],
    ['Aldi', String.raw`\baldi\b`],
    ['Rewe', String.raw`\brewe\b`],
    ['Edeka', String.raw`\bedeka\b`],
    ['Kaufland', String.raw`\bkaufland\b`],
    ['Tesco', String.raw`\btesco\b`],
    ["Sainsbury's", String.raw`\bsainsbury`],
    ['Carrefour', String.raw`\bcarrefour\b`],
    ['Albert Heijn', String.raw`\balbert ?heijn\b`],
    ['Walmart', String.raw`\bwal ?[-*.]? ?mart\b`],
    ['Target', String.raw`^target\b|\btarget\.com`],
    ['Costco', String.raw`\bcostco\b`],
  ] as const
).map(([name, src]) => [name, new RegExp(skeletonPattern(src), 'gm')] as const);

function chainIn(lines: readonly Line[]): string | undefined {
  const text = skeleton(lines.map((l) => l.f.trim()).join('\n'));
  let best: { name: string; n: number; at: number } | undefined;
  for (const [name, re] of CHAINS) {
    const at = [...text.matchAll(re)].map((h) => h.index);
    // Aksanlı "ŞOK" (sokak kısaltması "SOK." değil) da ŞOK'tur.
    if (name === 'ŞOK' && lines.some((l) => /(^|[^\p{L}])ŞOK(?![\p{L}.])/u.test(l.raw))) {
      at.push(text.length);
    }
    if (!at.length || (name === 'Carrefour' && best?.name === 'CarrefourSA')) continue;
    const first = Math.min(...at);
    if (!best || at.length > best.n || (at.length === best.n && first < best.at)) {
      best = { name, n: at.length, at: first };
    }
  }
  return best?.name;
}

/** İşyeri adı olamayacak satırlar: belge başlıkları, adres/vergi/iletişim, kasa bilgileri. */
const MERCHANT_SKIP =
  /\b(fis|fisi|fatura|faturasi|receipt|invoice|bilgi|nushasi?|musteri|satis|sale|kassenbon|rechnung|beleg|ticket|facture|scontrino|documento|factura|kassabon|bon|copy|kopya|original|orijinal|tarih|date|datum|saat|time|hosgeldiniz|welcome|tesekkur|thank|thanks|danke|merci|grazie|gracias|bedankt|vergi|vkn|tckn|mersis|tel|fax|phone|adres|address|cad|cd|sok|sk|mah|mh|bulvari|blv|no|kasiyer|cashier|kasse|caisse|cassa|caja|kassa|terminal|z no|eku|ettn|belge|onay|batch|ref|iban|uid|steuer|siret|nif|cif|p\.?iva|server|table|masa|garson|adisyon|eur|usd|tl|try|gbp)\b|www|http|\.com|@|[%*#]/;
/** Ürün satırı işaretleri: gramaj/hacim/adet ("125G", "1L", "2 KG", "10LU"). */
const ITEMISH_RE = /\d\s?(g|gr|kg|ml|cl|l|lt|ltr|adet|ad|li|lu|lik|luk|pcs|pk|cl|oz|lb)\b|%\s?\d/;
/** Sondaki hukuki ek (foldText metninde): A.Ş., Ltd. Şti., San. ve Tic., GmbH, Inc., S.A. ... */
const LEGAL_SUFFIX_RE =
  /[\s,]+(a\.?\s?s\.?|ltd\.?|sti\.?|san\.?|ve|tic\.?|ticaret|gmbh|&|co\.?|kg|inc\.?|llc|plc|corp\.?|s\.?a\.?|s\.?l\.?|s\.?r\.?l\.?|sarl|b\.?v\.?|ag)\s*$/;

function titleCase(s: string, locale: 'tr' | 'en'): string {
  const loc = locale === 'tr' ? 'tr' : 'en';
  return s
    .toLocaleLowerCase(loc)
    .split(/\s+/)
    .map((w) => (w ? w[0].toLocaleUpperCase(loc) + w.slice(1) : w))
    .join(' ');
}

function cleanName(raw: string, locale: 'tr' | 'en'): string {
  let s = raw.replace(/\s+/g, ' ').trim();
  // foldText harf harf eşler (uzunluk korunur): ek katlanmış metinde bulunur, asıldan kesilir.
  for (let k = 0; k < 6; k++) {
    const m = LEGAL_SUFFIX_RE.exec(foldText(s));
    const next = m ? s.slice(0, m.index).trim() : s;
    if (next === s || next.replace(/[^\p{L}]/gu, '').length < 2) break;
    s = next;
  }
  return titleCase(s.replace(/[\s,.;:-]+$/, ''), locale).slice(0, 60);
}

function merchantIn(lines: readonly Line[], locale: 'tr' | 'en'): string {
  const chain = chainIn(lines);
  if (chain) return chain;

  // POS slipi: "ÜYE İŞYERİ: ÖRNEK GIDA".
  for (const l of lines) {
    if (/^(uye )?is ?yeri( adi| unvani)?\s*:|^merchant( name)?\s*:/.test(l.f)) {
      const name = l.raw.slice(l.raw.indexOf(':') + 1).trim();
      if (name.replace(/[^\p{L}]/gu, '').length >= 3) return cleanName(name, locale);
    }
  }

  // Sezgisel: fişin başındaki ilk ad benzeri satır. Ürün satırları (gramajlı, yüzdeli, fiyatı
  // altında yazan ya da ürün satırlarına komşu olanlar) elenir; emin değilsek boş döner.
  const itemLike = (l: Line | undefined) => !!l && !l.kind && ITEMISH_RE.test(l.f);
  for (let i = 0; i < Math.min(lines.length, 8); i++) {
    const l = lines[i];
    const line = l.raw.trim();
    const letters = line.replace(/[^\p{L}]/gu, '');
    if (letters.length < 3) continue;
    // Çoğunluğu rakam olan satırlar (adres, telefon, vergi no) işyeri adı değildir.
    if (letters.length < line.replace(/\s/g, '').length * 0.6) continue;
    if (l.kind || l.toks.length || MERCHANT_SKIP.test(l.f) || ITEMISH_RE.test(l.f)) continue;
    if (lines[i + 1]?.valueOnly || itemLike(lines[i + 1]) || itemLike(lines[i - 1])) continue;
    return cleanName(line, locale);
  }
  return '';
}

// ---------------------------------------------------------------------------------------------

/** Küsuratsız para birimleri: fişte tutarlar ondalıksız yazılır ("¥1,280", "₩12,000"). */
const ZERO_DECIMAL: readonly Currency[] = ['JPY', 'KRW', 'HUF', 'ISK', 'IDR'];

/**
 * Küsuratsız para birimli fişte tutarları ",00" ile tamamlar ki iki ondalıklı tutar okuyucusu
 * onları görsün. Yalnızca sembollü ("¥1,280", "1,280円") ya da binlik ayraçlı tutarlara dokunulur;
 * adet, tarih ve saat gibi küçük çıplak sayılar değişmez.
 */
function withZeroDecimals(text: string): string {
  return text
    .replace(/([¥￥₩]\s?)(\d{1,3}(?:[,.]\d{3})+|\d+)(?![\d.,])/g, '$1$2,00')
    .replace(/(^|[^\d.,])(\d{1,3}(?:[,.]\d{3})+|\d+)(\s?(?:円|원|ft|kr)\b|\s?(?:円|원))/gi, '$1$2,00$3')
    .replace(/(^|[^\d.,¥￥₩])(\d{1,3}(?:,\d{3})+)(?![\d.,])/g, '$1$2,00');
}

export function parseReceiptText(
  rawBlocks: readonly string[],
  ctx: ReceiptContext
): ParsedReceipt {
  const first = currencyIn(rawBlocks.join('\n'));
  const blocks = first && ZERO_DECIMAL.includes(first) ? rawBlocks.map(withZeroDecimals) : rawBlocks;
  const lines = blocks.flatMap((b, block) =>
    b
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => analyzeLine(l, block))
  );

  const { amount, uncertain } = pickAmount(lines);
  const text = lines.map((l) => l.raw).join('\n');
  const currency = currencyIn(text);

  const preferMdy = ctx.locale === 'en' && (currency === undefined || currency === 'USD');
  let date: string | undefined;
  for (const l of lines) {
    const d = dateIn(l.f, preferMdy, ctx.today);
    if (d) {
      date = d;
      break;
    }
  }

  // Ad büyük/küçük harfi fişin dilinde: TR'de "I" → "ı"; yabancı fişte "BÄCKEREI" → "Bäckerei".
  const nameLocale = currency === 'TRY' ? 'tr' : currency ? 'en' : ctx.locale;
  const out: ParsedReceipt = { kind: 'expense', note: merchantIn(lines, nameLocale) };
  if (amount != null) out.amount = amount;
  if (amount != null && uncertain) out.amountUncertain = true;
  if (date) out.date = date;
  if (currency) out.currency = currency;
  return out;
}
