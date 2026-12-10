import { SUPPORTED_CURRENCIES } from '@/lib/currencies';
import type { CategoryKind, Currency } from '@/types';

/**
 * Doğal dilden işlem ayrıştırma (TR/EN), tamamen cihazda ve kural tabanlı.
 * "dün 250 tl migros", "spent $12.50 on coffee yesterday", "maaş 45.000 ₺ 1 mart".
 * Sonuç yalnızca formu ÖN DOLDURUR; kullanıcı kaydetmeden önce görür ve düzeltebilir.
 */

export type ParseAccount = {
  id: string;
  /** Görünen ad (çevrilmiş). */
  name: string;
  type: string;
  currency: Currency;
};

export type ParseContext = {
  locale: 'tr' | 'en';
  /** Kullanıcının yerel bugünü, 'YYYY-MM-DD'. */
  today: string;
  accounts?: ParseAccount[];
};

export type ParsedTransaction = {
  amount?: number;
  currency?: Currency;
  kind?: CategoryKind;
  date?: string;
  accountId?: string;
  /** Metin bir abonelikten söz ediyor ("netflix aboneliği", "spotify subscription"). */
  subscription?: boolean;
  /** Abonelikse hizmet adı (abonelik sözcükleri çıkarılmış not), ör. "Netflix". */
  serviceName?: string;
  /** Tutar/tarih/para birimi gibi tanınan parçalar çıkarıldıktan sonra kalan metin. */
  note: string;
};

const FOLD: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
  â: 'a',
  î: 'i',
  û: 'u',
};

/** Küçük harf (Türkçe kurallarıyla) + aksan katlama: eşleştirme için tek biçim. */
export function foldText(s: string): string {
  return s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => FOLD[c] ?? c);
}

const CURRENCY_WORDS: [string, Currency][] = [
  ['tl', 'TRY'],
  ['try', 'TRY'],
  ['lira', 'TRY'],
  ['₺', 'TRY'],
  ['usd', 'USD'],
  ['dolar', 'USD'],
  ['dollar', 'USD'],
  ['bucks', 'USD'],
  ['buck', 'USD'],
  ['$', 'USD'],
  ['eur', 'EUR'],
  ['euro', 'EUR'],
  ['avro', 'EUR'],
  ['€', 'EUR'],
  ['gbp', 'GBP'],
  ['sterlin', 'GBP'],
  ['pound', 'GBP'],
  ['£', 'GBP'],
  ['chf', 'CHF'],
  ['frank', 'CHF'],
  ['franc', 'CHF'],
  ['jpy', 'JPY'],
  ['yen', 'JPY'],
  ['¥', 'JPY'],
  ['rupiah', 'IDR'],
  ['rupi', 'INR'],
  ['rupee', 'INR'],
  ['kron', 'SEK'],
  ['crown', 'SEK'],
  ['zloti', 'PLN'],
  ['zloty', 'PLN'],
  ['forint', 'HUF'],
  ['ley', 'RON'],
  ['lei', 'RON'],
  ['sekel', 'ILS'],
  ['shekel', 'ILS'],
  ['yuan', 'CNY'],
  ['renminbi', 'CNY'],
  ['won', 'KRW'],
  ['ringgit', 'MYR'],
  ['baht', 'THB'],
  ['peso', 'MXN'],
  ['rand', 'ZAR'],
  ['real', 'BRL'],
  ['reais', 'BRL'],
  ...SUPPORTED_CURRENCIES.map((c) => [c.toLowerCase(), c] as [string, Currency]),
];
/** Tutar yanında olmadan tek başına para birimi sayılmayacak (İngilizce/Türkçe sözcük de olan) adlar. */
const AMBIGUOUS_CURRENCY_WORDS = new Set(['won', 'real', 'rand', 'try', 'ley', 'lei', 'crown', 'php', 'cad', 'ils']);
/** Ülke nitelemesi: "kanada doları", "canadian dollars", "norveç kronu". */
const CURRENCY_QUALIFIERS: Record<string, Partial<Record<Currency, Currency>>> = {
  kanada: { USD: 'CAD' },
  canadian: { USD: 'CAD' },
  avustralya: { USD: 'AUD' },
  australian: { USD: 'AUD' },
  aussie: { USD: 'AUD' },
  zelanda: { USD: 'NZD' },
  singapur: { USD: 'SGD' },
  singapore: { USD: 'SGD' },
  hong: { USD: 'HKD' },
  kong: { USD: 'HKD' },
  amerikan: { USD: 'USD' },
  american: { USD: 'USD' },
  norvec: { SEK: 'NOK' },
  norwegian: { SEK: 'NOK' },
  danimarka: { SEK: 'DKK' },
  danish: { SEK: 'DKK' },
  izlanda: { SEK: 'ISK' },
  icelandic: { SEK: 'ISK' },
  isvec: { SEK: 'SEK' },
  swedish: { SEK: 'SEK' },
  isvicre: { CHF: 'CHF' },
  swiss: { CHF: 'CHF' },
  meksika: { MXN: 'MXN' },
  mexican: { MXN: 'MXN' },
  filipin: { MXN: 'PHP' },
  philippine: { MXN: 'PHP' },
  ingiliz: { GBP: 'GBP' },
  british: { GBP: 'GBP' },
  japon: { JPY: 'JPY' },
  japanese: { JPY: 'JPY' },
  hindistan: { INR: 'INR' },
  indian: { INR: 'INR' },
  endonezya: { INR: 'IDR' },
  indonesian: { INR: 'IDR' },
  brezilya: { BRL: 'BRL' },
  brazilian: { BRL: 'BRL' },
  guney: { ZAR: 'ZAR', KRW: 'KRW' },
};
const SYMBOL_CURRENCY: Record<string, Currency> = {
  '₺': 'TRY',
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₹': 'INR',
  '₩': 'KRW',
  '₪': 'ILS',
};

const INCOME_WORDS = [
  'maas',
  'gelir',
  'kazanc',
  'kazandim',
  'ikramiye',
  'prim',
  'salary',
  'income',
  'earned',
  'received',
  'bonus',
  'paycheck',
  'yatti',
  'refund',
  'iade',
];
/** Bu sözcükler varsa gelirdir; "paid"/"ödedim" gibi genel gider sözcüklerinden üstündür. */
const STRONG_INCOME = ['maas', 'salary', 'paycheck', 'ikramiye', 'bonus', 'bordro', 'payroll'];
const EXPENSE_WORDS = [
  'harcadim',
  'harcama',
  'odedim',
  'gider',
  'spent',
  'paid',
  'bought',
  'expense',
  'harcad',
  'satin',
];
const FILLER = new Set([
  'icin',
  'olarak',
  'ile',
  'icin:',
  'for',
  'on',
  'at',
  'with',
  'to',
  'the',
  'a',
  'an',
  've',
  'and',
  'de',
  'da',
  // Konuşurken söylenen ama nota anlam katmayan sözcükler.
  'kategori',
  'kategorisi',
  'kategorisine',
  'kategorisinde',
  'kategoride',
  'kategoriye',
  'category',
  'yaptim',
  'aldim',
  'ettim',
  'verdim',
  'tuttu',
  'gitti',
  'olarak',
  'lazim',
  'i',
  'my',
  'me',
  'was',
  'it',
  'just',
  'some',
  'got',
  'get',
  'tutari',
  'ucret',
  'tarihinde',
  'tarihli',
  'tarihte',
]);

/** Küsurat birimleri: "50 kuruş", "99 cents", "40 pence". */
const SUBUNIT_RE = /^(kurus|krs|cent|cents|sent|penny|pence|centime|cts)$/;
/** "a month", "per month", "aylık", "her ay": tutarın sıklığı; nota girmez. */
const PERIOD_WORDS = ['aylik', 'monthly', 'yillik', 'yearly', 'annually', 'haftalik', 'weekly'];

const SUBSCRIPTION_WORDS = ['abonelig', 'abonelik', 'abone', 'subscription', 'uyelik', 'uyeligi'];
const isSubscriptionWord = (f: string) => SUBSCRIPTION_WORDS.some((w) => f.startsWith(w));

/** Göreli süre birimi: "5 gün önce", "2 hafta önce", "1 ay önce", "3 weeks ago". */
function relUnit(f: string): 'd' | 'w' | 'm' | 'y' | null {
  if (f.startsWith('gun') || f === 'day' || f === 'days') return 'd';
  if (f.startsWith('hafta') || f === 'week' || f === 'weeks') return 'w';
  if (f === 'ay' || f === 'aylik' || f === 'month' || f === 'months') return 'm';
  if (f === 'yil' || f === 'sene' || f === 'year' || f === 'years') return 'y';
  return null;
}
const isAgo = (f: string) => ['once', 'oncesi', 'evvel', 'ago', 'before'].includes(f);
const TIME_OF_DAY = ['sabah', 'ogle', 'ogleden', 'oglen', 'aksam', 'gece', 'morning', 'evening', 'night', 'afternoon', 'tonight'];

const MONTHS: Record<string, number> = {
  ocak: 1,
  subat: 2,
  mart: 3,
  nisan: 4,
  mayis: 5,
  haziran: 6,
  temmuz: 7,
  agustos: 8,
  eylul: 9,
  ekim: 10,
  kasim: 11,
  aralik: 12,
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
// Uzun adlar önce: "cumartesi" "cuma"dan, "pazartesi" "pazar"dan önce denenir.
const WEEKDAYS: [string, number][] = [
  ['pazartesi', 1],
  ['cumartesi', 6],
  ['carsamba', 3],
  ['persembe', 4],
  ['sali', 2],
  ['cuma', 5],
  ['pazar', 0],
  ['monday', 1],
  ['tuesday', 2],
  ['wednesday', 3],
  ['thursday', 4],
  ['friday', 5],
  ['saturday', 6],
  ['sunday', 0],
];

type Token = { raw: string; f: string; used: boolean };

function isoAdd(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Ay ekler; hedef ayda o gün yoksa ayın son günü (31 Mart − 1 ay → 28/29 Şubat). */
function isoAddMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

function isoOf(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Yılsız tarih: bu yıl; bugünden sonraysa geçen yıl (geçmiş harcama varsayımı). */
function dayMonth(d: number, m: number, today: string, year?: number): string | null {
  if (year != null) return isoOf(year < 100 ? 2000 + year : year, m, d);
  const y = Number(today.slice(0, 4));
  const iso = isoOf(y, m, d);
  if (iso && iso > today) return isoOf(y - 1, m, d);
  return iso;
}

/** "1.250,50" / "1,250.50" / "12,5" / "1.250" → sayı. Tek ayırıcı + 3 hane: TR'de nokta, EN'de virgül binliktir. */
export function parseNumber(s: string, locale: 'tr' | 'en'): number | null {
  if (!/^\d[\d.,]*$/.test(s) || /[.,]$/.test(s)) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ',';
    const thou = dec === '.' ? ',' : '.';
    normalized = s.split(thou).join('').replace(dec, '.');
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = s.split(sep);
    const groupsOf3 = parts.length > 1 && parts.slice(1).every((p) => p.length === 3);
    const thousandSep = locale === 'tr' ? '.' : ',';
    if (parts.length > 2 && groupsOf3) normalized = parts.join('');
    else if (parts.length > 2) return null;
    else if (groupsOf3 && sep === thousandSep) normalized = parts.join('');
    else normalized = parts.join('.');
  } else normalized = s;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function matchCurrencyWord(f: string): Currency | undefined {
  for (const [w, c] of CURRENCY_WORDS) {
    if (f === w) return c;
    // Kısa kodlar ("yen", "usd") yalnızca tam ya da kesme işaretli ("usd'lik"); "yeni" yen değildir.
    if (w.length <= 3 || w === 'real' || w === 'rand') {
      if (f.startsWith(`${w}'`)) return c;
    } else if (f.startsWith(w) && /^[a-z]*'?[a-z]*$/.test(f.slice(w.length))) return c;
  }
  return undefined;
}

const startsWithAny = (f: string, words: string[]) => words.some((w) => f.startsWith(w));

// Sesli girişte tanıyıcı sayıları bazen yazıyla verir ("yüz elli lira", "iki bin"). Katlanmış
// (foldText) Türkçe sayı sözcükleri.
const TR_UNITS: Record<string, number> = {
  bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9,
};
const TR_TENS: Record<string, number> = {
  on: 10, yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90,
};
const TR_SCALES: Record<string, number> = { bin: 1_000, milyon: 1_000_000 };
const NON_MONEY_UNITS = ['dakika', 'saat', 'hafta', 'kilo', 'kg', 'gram', 'adet', 'tane', 'kisi', 'litre'];
const EN_UNITS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19,
};
const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const EN_SCALES: Record<string, number> = { thousand: 1_000, million: 1_000_000 };
const EN_NON_MONEY = ['minute', 'hour', 'kilo', 'kg', 'item', 'people', 'person', 'piece', 'ticket', 'time'];

type NumberLang = {
  units: Record<string, number>;
  tens: Record<string, number>;
  hundred: string;
  scales: Record<string, number>;
  nonMoney: string[];
};
const NUMBER_LANGS: Record<'tr' | 'en', NumberLang> = {
  tr: { units: TR_UNITS, tens: TR_TENS, hundred: 'yuz', scales: TR_SCALES, nonMoney: NON_MONEY_UNITS },
  en: { units: EN_UNITS, tens: EN_TENS, hundred: 'hundred', scales: EN_SCALES, nonMoney: EN_NON_MONEY },
};
const isNumberWord = (f: string, L: NumberLang = NUMBER_LANGS.tr) =>
  f in L.units || f in L.tens || f === L.hundred || f in L.scales;

/**
 * Yazıyla sayı dizilerini rakama çevirir ("yüz elli" → "150", "iki bin beş yüz" → "2500").
 * Yanlış tutar üretmemek için tek başına küçük birler ("bir kahve", "iki simit") çevrilmez;
 * ancak hemen ardından para birimi sözcüğü geliyorsa ("beş lira") çevrilir.
 */
export function wordsToDigits(text: string, locale: 'tr' | 'en' = 'tr'): string {
  const L = NUMBER_LANGS[locale];
  // "twenty-five" → "twenty five"
  const raw = (locale === 'en' ? text.replace(/([a-z])-([a-z])/gi, '$1 $2') : text)
    .split(/\s+/)
    .filter(Boolean);
  const f = raw.map((w) => foldText(w).replace(/[.,!?;:]+$/g, ''));
  const isNum = (k: number) =>
    isNumberWord(f[k], L) ||
    // "a hundred", "one hundred and twenty"
    (locale === 'en' && (f[k] === 'a' || f[k] === 'an') && (f[k + 1] === 'hundred' || f[k + 1] in EN_SCALES)) ||
    (locale === 'en' && f[k] === 'and' && k > 0 && (f[k - 1] === 'hundred' || f[k - 1] in EN_SCALES) && isNumberWord(f[k + 1] ?? '', L));
  const out: string[] = [];
  for (let i = 0; i < raw.length; ) {
    if (!isNum(i) || f[i] === 'and') {
      out.push(raw[i++]);
      continue;
    }
    let j = i;
    let total = 0;
    let group = 0;
    let cents: number | null = null;
    while (j < raw.length && isNum(j)) {
      const w = f[j];
      if (w === 'and') {
        j++;
        continue;
      }
      const small = w in L.units ? L.units[w] : w in L.tens ? L.tens[w] : null;
      if (small != null) {
        // EN fiyat söyleyişi: "twelve fifty" = 12,50; "four ninety nine" = 4,99.
        if (locale === 'en' && total === 0 && group > 0 && group < 100 && group % 100 !== 0 &&
            (w in L.tens || small >= 10) && !(group % 10 === 0 && group >= 20 && small < 10)) {
          let c = small;
          let k = j + 1;
          if (w in L.tens && f[k] in L.units && L.units[f[k]] < 10) c += L.units[f[k++]];
          cents = c;
          j = k;
          break;
        }
        group += small;
      } else if (w === 'a' || w === 'an') group += 1;
      else if (w === L.hundred) group = (group || 1) * 100;
      else {
        total += (group || 1) * L.scales[w];
        group = 0;
      }
      j++;
    }
    const whole = total + group;
    if (cents != null) {
      out.push(`${whole}.${String(cents).padStart(2, '0')}`);
      i = j;
      continue;
    }
    const value = whole;
    // Göreli tarih ("beş gün önce", "iki hafta önce", "bir ay önce"): sayı her zaman çevrilir.
    if (j < raw.length && relUnit(f[j]) && isAgo(f[j + 1] ?? '')) {
      out.push(String(value));
      i = j;
      continue;
    }
    // "iki buçuk milyon": buçuk'tan önceki küçük sayı da tutardır.
    const halfNext = f[j] === 'bucuk';
    const onlySmallUnit = j - i === 1 && f[i] in L.units && L.units[f[i]] < 10 && !halfNext;
    const currencyNext =
      j < raw.length && (matchCurrencyWord(f[j]) !== undefined || SUBUNIT_RE.test(f[j]));
    // Miktar/süre bildiren sayı tutar değildir ("on dakika önce", "iki kilo"): olduğu gibi kalır.
    const unitNext = j < raw.length && L.nonMoney.some((u) => f[j].startsWith(u));
    // "2 bin" gibi rakam + çarpan zaten aşağıda ele alınır; çarpan tek başına çevrilmez.
    const scaleAfterDigit =
      j - i === 1 &&
      f[i] in L.scales &&
      i > 0 &&
      (/\d$/.test(raw[i - 1]) || f[i - 1] === 'bucuk');
    // Yalnız "a"/"an" (sayı sözcüğü olmadan) sayı değildir.
    const bareArticle = f.slice(i, j).every((w) => w === 'a' || w === 'an' || w === 'and');
    if ((onlySmallUnit && !currencyNext) || unitNext || scaleAfterDigit || bareArticle) {
      out.push(raw[i++]);
      continue;
    }
    out.push(String(value));
    i = j;
  }
  return out.join(' ');
}

export function parseTransactionText(text: string, ctx: ParseContext): ParsedTransaction {
  const out: ParsedTransaction = { note: '' };
  const tokens: Token[] = wordsToDigits(text, ctx.locale)
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, f: foldText(raw).replace(/^[("'“]+|[)"'”.,!?;:]+$/g, ''), used: false }));
  const { today, locale } = ctx;

  // 1) Göreli tarihler ve gün adları.
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const next = tokens[i + 1]?.f ?? '';
    if (t.f === 'bugun' || t.f === 'today') {
      out.date ??= today;
      t.used = true;
    } else if (t.f.startsWith('dun') && t.f.length <= 5) {
      out.date ??= isoAdd(today, -1);
      t.used = true;
    } else if (t.f === 'yesterday') {
      out.date ??= isoAdd(today, -1);
      t.used = true;
    } else if (
      t.f === 'day' &&
      next === 'before' &&
      tokens[i + 2]?.f === 'yesterday'
    ) {
      out.date ??= isoAdd(today, -2);
      t.used = tokens[i + 1].used = tokens[i + 2].used = true;
      if (tokens[i - 1]?.f === 'the') tokens[i - 1].used = true;
    } else if (['onceki', 'evvelsi', 'evvelki'].includes(t.f) && next.startsWith('gun')) {
      out.date ??= isoAdd(today, -2);
      t.used = tokens[i + 1].used = true;
    } else if (
      (/^\d{1,3}$/.test(t.f) || t.f === 'a' || t.f === 'one') &&
      relUnit(next) &&
      isAgo(tokens[i + 2]?.f ?? '')
    ) {
      const n = /^\d+$/.test(t.f) ? Number(t.f) : 1;
      const unit = relUnit(next)!;
      const d =
        unit === 'd'
          ? isoAdd(today, -n)
          : unit === 'w'
            ? isoAdd(today, -7 * n)
            : isoAddMonths(today, unit === 'm' ? -n : -12 * n);
      out.date ??= d;
      t.used = tokens[i + 1].used = tokens[i + 2].used = true;
    } else if (
      /^\d{1,3}$|^(on|ten|bir|a|one|yarim|half)$/.test(t.f) &&
      /^(dakika|saat|minute|minutes|hour|hours)$/.test(next) &&
      isAgo(tokens[i + 2]?.f ?? '')
    ) {
      // "on dakika önce", "2 hours ago": bugün.
      out.date ??= today;
      t.used = tokens[i + 1].used = tokens[i + 2].used = true;
    } else if (relUnit(t.f) && isAgo(next) && !tokens[i - 1]?.used) {
      // Sayısız: "gün önce" değil ama "hafta önce" / "a week ago" gibi tekil kullanım.
      const unit = relUnit(t.f)!;
      if (unit !== 'd') {
        out.date ??= unit === 'w' ? isoAdd(today, -7) : isoAddMonths(today, unit === 'm' ? -1 : -12);
        t.used = tokens[i + 1].used = true;
      }
    } else if ((t.f === 'gecen' || t.f === 'last' || t.f === 'previous') && relUnit(next) && relUnit(next) !== 'd') {
      const unit = relUnit(next)!;
      out.date ??= unit === 'w' ? isoAdd(today, -7) : isoAddMonths(today, unit === 'm' ? -1 : -12);
      t.used = tokens[i + 1].used = true;
    } else if ((t.f === 'bu' || t.f === 'this') && TIME_OF_DAY.includes(next)) {
      out.date ??= today;
      t.used = tokens[i + 1].used = true;
    } else {
      // Yalnızca tam gün adı ("pazar"); "pazardan" (semt pazarı) gibi ekli biçimler sayılmaz.
      const wd = WEEKDAYS.find(([w]) => t.f === w || t.f === `${w}ki` || t.f === `${w}ku`);
      if (wd) {
        const todayDow = new Date(`${today}T00:00:00Z`).getUTCDay();
        out.date ??= isoAdd(today, -((todayDow - wd[1] + 7) % 7));
        t.used = true;
        const prev = tokens[i - 1];
        if (prev && (prev.f === 'gecen' || prev.f === 'last')) {
          prev.used = true;
          if (out.date === today) out.date = isoAdd(today, -7);
        }
      }
    }
  }

  // "dün akşam", "geçen cuma öğlen": tarih sözcüğünün yanındaki gün içi zaman nota girmez.
  if (out.date) {
    for (let i = 0; i < tokens.length; i++) {
      if (!tokens[i].used && TIME_OF_DAY.includes(tokens[i].f) && tokens[i - 1]?.used) {
        tokens[i].used = true;
      }
    }
  }

  // 2) Ay adlı tarihler: "12 mart", "mart 12", "march 12th".
  for (let i = 0; i < tokens.length; i++) {
    const m = MONTHS[tokens[i].f.replace(/'.*$/, '')];
    if (!m || tokens[i].used) continue;
    const before = tokens[i - 1];
    const after = tokens[i + 1];
    const dayTok = [before, after].find(
      (x) => x && !x.used && /^\d{1,2}(st|nd|rd|th|\.)?$/.test(x.f)
    );
    if (!dayTok) continue;
    const yearTok = tokens[i + (dayTok === after ? 2 : 1)];
    const year = yearTok && /^\d{4}$/.test(yearTok.f) ? Number(yearTok.f) : undefined;
    const iso = dayMonth(parseInt(dayTok.f, 10), m, today, year);
    if (!iso) continue;
    out.date ??= iso;
    tokens[i].used = dayTok.used = true;
    if (year != null) yearTok.used = true;
  }

  // 3) Tutar adayları ve sayısal tarihler.
  type Cand = {
    i: number;
    value: number;
    currency?: Currency;
    dateIso?: string | null;
    /** Yalnız küsurat adayıysa birim sözcüğünün sırası. */
    subunit?: number;
  };
  const cands: Cand[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.used) continue;
    let s = t.f;
    let currency: Currency | undefined;
    const sym = s[0] in SYMBOL_CURRENCY ? s[0] : s.at(-1)! in SYMBOL_CURRENCY ? s.at(-1)! : null;
    if (sym) {
      currency = SYMBOL_CURRENCY[sym];
      s = s.replace(sym, '');
    }
    s = s.replace(/'.*$/, '');
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (iso && !currency) {
      const d = isoOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
      if (d) {
        out.date ??= d;
        t.used = true;
        continue;
      }
    }
    const m = /^(\d[\d.,/]*)([a-z]*)$/.exec(s);
    if (!m) continue;
    let mult = 1;
    const suffix = m[2];
    if (suffix === 'k' || suffix === 'bin') mult = 1000;
    else if (suffix) {
      const c = matchCurrencyWord(suffix);
      if (!c) continue;
      currency = c;
    }
    // "on buçuk" = 10,5; "2 buçuk milyon" = 2.500.000.
    let half = 0;
    if (tokens[i + 1]?.f === 'bucuk' && !tokens[i + 1].used) {
      half = 0.5;
      tokens[i + 1].used = true;
    }
    // Ayrı kelime çarpanı / para birimi: "2 bin", "1,5 milyon", "250 tl".
    let k = i + 1;
    while (tokens[k]?.used && k <= i + 2) k++;
    const nf = tokens[k]?.f.replace(/'.*$/, '');
    let extra = 0;
    if (nf === 'bin' || nf === 'k' || nf === 'thousand' || nf === 'milyon' || nf === 'million') {
      mult = nf === 'milyon' || nf === 'million' ? 1_000_000 : 1000;
      tokens[k].used = true;
      // "5 bin 500 lira": çarpandan sonra gelen küçük sayı eklenir (ardından para birimi ya da son).
      const rest = tokens[k + 1];
      const restNext = tokens[k + 2];
      if (
        mult === 1000 &&
        rest &&
        !rest.used &&
        /^\d{1,3}$/.test(rest.f) &&
        (!restNext || matchCurrencyWord(restNext.f) !== undefined)
      ) {
        extra = Number(rest.f);
        rest.used = true;
      }
    }
    let ai = i + 1;
    while (tokens[ai]?.used && ai <= i + 4) ai++;
    const after = tokens[ai];
    if (!currency && after && !after.used) {
      const q = CURRENCY_QUALIFIERS[after.f];
      // "20 kanada doları" / "20 canadian dollars" / "500 norveç kronu"
      let qi = ai + 1;
      if ((after.f === 'hong' && tokens[qi]?.f === 'kong') || (after.f === 'yeni' && tokens[qi]?.f === 'zelanda')) qi++;
      const qc = q && tokens[qi] && !tokens[qi].used ? matchCurrencyWord(tokens[qi].f) : undefined;
      const c = matchCurrencyWord(after.f);
      if (qc) {
        currency = q[qc] ?? qc;
        for (let x = ai; x <= qi; x++) tokens[x].used = true;
      } else if (c) {
        currency = c;
        after.used = true;
      }
    }
    if (!currency && i > 0 && !tokens[i - 1].used) {
      const c = matchCurrencyWord(tokens[i - 1].f);
      if (c && tokens[i - 1].f.length <= 4) {
        currency = c;
        tokens[i - 1].used = true;
      }
    }
    // Sayısal tarih: gg.aa(.yyyy) / gg/aa(/yyyy). EN'de eğik çizgi ay/gün.
    let dateIso: string | null | undefined;
    const dm = /^(\d{1,2})([./])(\d{1,2})(?:\2(\d{2}|\d{4}))?$/.exec(m[1]);
    if (dm && !currency && mult === 1) {
      const [a, b] = [Number(dm[1]), Number(dm[3])];
      const [d, mo] = dm[2] === '/' && locale === 'en' ? [b, a] : [a, b];
      if (mo >= 1 && mo <= 12) dateIso = dayMonth(d, mo, today, dm[4] ? Number(dm[4]) : undefined);
      if (dm[4] && dateIso) {
        out.date ??= dateIso;
        t.used = true;
        continue;
      }
    }
    const value = parseNumber(m[1], locale);
    if (value == null || value <= 0) {
      // "12/3" gibi yalnızca tarih olabilen biçim.
      if (dateIso) cands.push({ i, value: 0, dateIso });
      continue;
    }
    // Yalnız küsurat: "99 cents", "50 kuruş" → 0,99 / 0,50.
    if (!currency && after && !after.used && SUBUNIT_RE.test(after.f) && value < 100 && mult === 1) {
      cands.push({
        i,
        value: value / 100,
        currency: /^(kurus|krs)/.test(after.f) ? 'TRY' : /^(penny|pence)/.test(after.f) ? 'GBP' : undefined,
        subunit: ai,
      });
      continue;
    }
    cands.push({ i, value: (value + half) * mult + extra, currency, dateIso });
  }
  // Tarih gibi görünen bir aday ("12.03"), başka bir tutar adayı varsa tarih sayılır.
  const nonDate = cands.filter((c) => !c.dateIso);
  for (const c of cands) {
    if (c.dateIso && (nonDate.length > 0 || c.value === 0)) {
      out.date ??= c.dateIso;
      tokens[c.i].used = true;
    }
  }
  const amountCands = cands.filter((c) => !tokens[c.i].used);
  // Önce para birimli ana tutar; yalnız küsurat ("50 kuruş") ana tutarın parçasıdır, en son seçilir.
  const pick =
    amountCands.find((c) => c.currency && c.subunit == null) ??
    amountCands.find((c) => c.subunit == null) ??
    amountCands[0];
  if (pick) {
    const v = Math.round(pick.value * 100) / 100;
    if (v > 0 && v < 1e12) {
      out.amount = v;
      if (pick.currency) out.currency = pick.currency;
      tokens[pick.i].used = true;
      if (pick.subunit != null) tokens[pick.subunit].used = true;
      // "340 lira 50 kuruş" / "12 dollars and 50 cents": küsurat eklenir.
      let k = pick.i + 1;
      while (tokens[k]?.used) k++;
      if (tokens[k]?.f === 've' || tokens[k]?.f === 'and') k++;
      const sub = tokens[k];
      const unitTok = tokens[k + 1];
      if (
        sub &&
        !sub.used &&
        /^\d{1,2}$/.test(sub.f) &&
        unitTok &&
        SUBUNIT_RE.test(unitTok.f) &&
        Number.isInteger(v)
      ) {
        out.amount = Math.round((v + Number(sub.f) / 100) * 100) / 100;
        sub.used = unitTok.used = true;
        if (tokens[k - 1]?.f === 've' || tokens[k - 1]?.f === 'and') tokens[k - 1].used = true;
      }
    }
  }
  // Tutarın yanında olmayan para birimi kelimesi ("dolar olarak 20").
  if (!out.currency) {
    for (const t of tokens) {
      const c =
        !t.used && t.f.length <= 6 && !AMBIGUOUS_CURRENCY_WORDS.has(t.f) ? matchCurrencyWord(t.f) : undefined;
      if (c) {
        out.currency = c;
        t.used = true;
        break;
      }
    }
  }

  // 4) Yön (gelir/gider).
  // Güçlü gelir sözcüğü ("maaş", "salary") ya da "got paid" varsa gelir; genel gider sözcüğünden üstündür.
  const strongIncome = tokens.some(
    (t, i) =>
      (!t.used && STRONG_INCOME.some((w) => t.f.startsWith(w))) ||
      (t.f === 'paid' && ['got', 'get', 'been', 'getting'].includes(tokens[i - 1]?.f ?? ''))
  );
  if (strongIncome) out.kind = 'income';
  for (const t of tokens) {
    if (t.used) continue;
    if (strongIncome && (t.f === 'paid' || t.f === 'got')) {
      t.used = true;
      continue;
    }
    if (startsWithAny(t.f, INCOME_WORDS)) {
      out.kind ??= 'income';
      // "maaş" not olarak da anlamlı: kullanılmış sayma.
      if (!['maas', 'salary', 'ikramiye', 'prim', 'bonus'].some((w) => t.f.startsWith(w)))
        t.used = true;
    } else if (startsWithAny(t.f, EXPENSE_WORDS)) {
      out.kind ??= 'expense';
      t.used = true;
    }
  }

  // 5) Hesap: ad eşleşmesi; yoksa "kart"/"nakit" tek hesaba işaret ediyorsa o.
  const accounts = ctx.accounts ?? [];
  const folded = tokens.map((t) => t.f);
  for (const a of accounts) {
    const words = foldText(a.name)
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    if (words.length === 0) continue;
    for (let i = 0; i + words.length <= tokens.length; i++) {
      const ok = words.every((w, k) => {
        const f = folded[i + k];
        return f === w || (w.length >= 4 && f.startsWith(w) && f.length - w.length <= 4);
      });
      if (ok && words.every((_, k) => !tokens[i + k].used)) {
        out.accountId = a.id;
        for (let k = 0; k < words.length; k++) tokens[i + k].used = true;
        break;
      }
    }
    if (out.accountId) break;
  }
  if (!out.accountId) {
    const byType = (type: string) => accounts.filter((a) => a.type === type);
    for (let i = 0; i < tokens.length && !out.accountId; i++) {
      const t = tokens[i];
      if (t.used) continue;
      const isCard = t.f.startsWith('kart') || t.f === 'card' || t.f === 'credit';
      const isCash = t.f.startsWith('nakit') || t.f === 'cash';
      const list = isCard ? byType('credit_card') : isCash ? byType('cash') : [];
      if (list.length === 1) {
        out.accountId = list[0].id;
        t.used = true;
        if (tokens[i - 1]?.f === 'kredi') tokens[i - 1].used = true;
        if (tokens[i + 1]?.f.startsWith('kart')) tokens[i + 1].used = true;
      }
    }
  }

  // Sıklık ifadeleri ("a month", "per month", "aylık", "her ay") nota girmez.
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.used) continue;
    const prev = tokens[i - 1];
    if (PERIOD_WORDS.includes(t.f)) t.used = true;
    else if (
      ['month', 'year', 'week', 'ay', 'yil', 'hafta'].includes(t.f) &&
      prev &&
      ['a', 'per', 'every', 'each', 'her'].includes(prev.f)
    ) {
      t.used = prev.used = true;
    } else if (['ayda', 'yilda', 'haftada'].includes(t.f) && prev?.f === 'bir') {
      t.used = prev.used = true;
    }
  }

  // 6) Not: kalan kelimeler (dolgu kelimeleri hariç), özgün yazımıyla.
  const rest = tokens
    .filter((t) => !t.used && t.f && !FILLER.has(t.f))
    .map((t) => t.raw.replace(/^[,.;:]+|[,.;:]+$/g, ''))
    .filter(Boolean)
    .join(' ')
    .trim();
  const cap = (x: string) =>
    x ? x.charAt(0).toLocaleUpperCase(locale === 'tr' ? 'tr' : 'en') + x.slice(1) : '';
  // Aynı sözcük art arda iki kez ("abonelik ... aboneliği") notu kalabalıklaştırmasın: abonelik
  // sözcüklerinden yalnız sonuncusu kalır.
  const kept = tokens.filter((t) => !t.used && t.f && !FILLER.has(t.f));
  const subIdx = kept.map((t, i) => (isSubscriptionWord(t.f) ? i : -1)).filter((i) => i >= 0);
  if (subIdx.length > 0) {
    out.subscription = true;
    const service = kept
      .filter((t) => !isSubscriptionWord(t.f))
      .map((t) => t.raw.replace(/^[,.;:]+|[,.;:]+$/g, ''))
      .filter(Boolean)
      .join(' ');
    if (service) out.serviceName = cap(service).slice(0, 60);
  }
  const noteWords = kept
    .filter((t, i) => !subIdx.includes(i) || i === subIdx.at(-1))
    .map((t) => t.raw.replace(/^[,.;:]+|[,.;:]+$/g, ''))
    .filter(Boolean);
  out.note = cap(noteWords.join(' ').trim() || rest);
  if (out.note.length > 200) out.note = out.note.slice(0, 200);
  return out;
}
