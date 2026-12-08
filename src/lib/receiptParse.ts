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

// Katlanmış (küçük harf, aksansız) anahtar sözcükler. Öncelik: genel toplam > toplam/tutar.
const GRAND_TOTAL = ['genel toplam', 'grand total', 'amount due', 'balance due', 'total due'];
const TOTAL = ['toplam', 'total', 'tutar', 'odenecek', 'amount', ' top '];
// Toplam sanılmaması gerekenler.
const EXCLUDE = [
  'ara toplam',
  'aratoplam',
  'subtotal',
  'sub total',
  'kdv',
  'topkdv',
  'vat',
  'tax',
  'indirim',
  'discount',
  'para ustu',
  'change',
  'nakit',
  'cash',
  'kredi karti',
  'card',
  'puan',
  'points',
  'iade',
];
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
    if (hasAny(f, MERCHANT_SKIP) || hasAny(f, TOTAL) || hasAny(f, GRAND_TOTAL)) continue;
    return titleCase(line.replace(/\s+/g, ' '), locale).slice(0, 60);
  }
  return '';
}

export function parseReceiptText(
  blocks: readonly string[],
  ctx: ReceiptContext
): ParsedTransaction {
  const lines = blocks
    .flatMap((b) => b.split(/\r?\n/))
    .map((l) => l.trim())
    .filter(Boolean);

  // Tutar: önce "genel toplam", sonra "toplam/tutar" satırı (değer aynı satırda ya da hemen
  // altındaki satırda). Birden çok aday varsa en sondaki (fişin altındaki) alınır.
  const pick = (words: readonly string[]): number | undefined => {
    let found: number | undefined;
    lines.forEach((line, i) => {
      const f = ` ${foldText(line)} `;
      if (!hasAny(f, words) || hasAny(f, EXCLUDE)) return;
      const here = moneyIn(line);
      const next = here.length ? here : i + 1 < lines.length ? moneyIn(lines[i + 1]) : [];
      if (next.length) found = next[next.length - 1];
    });
    return found;
  };
  let amount = pick(GRAND_TOTAL) ?? pick(TOTAL);
  if (amount == null) {
    // Yedek: hariç tutulan satırlar dışındaki en büyük ondalıklı tutar.
    const all = lines
      .filter((l) => !hasAny(` ${foldText(l)} `, EXCLUDE))
      .flatMap((l) => moneyIn(l));
    if (all.length) amount = Math.max(...all);
  }

  let date: string | undefined;
  for (const l of lines) {
    const d = dateIn(l, ctx.locale);
    if (d && d <= ctx.today) {
      date = d;
      break;
    }
  }

  const out: ParsedTransaction = { kind: 'expense', note: merchantIn(lines, ctx.locale) };
  if (amount != null) out.amount = amount;
  if (date) out.date = date;
  const currency = currencyIn(lines.join(' '));
  if (currency) out.currency = currency;
  return out;
}
