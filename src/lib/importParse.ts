import { foldText, parseNumber } from '@/lib/textParse';
import type { CategoryKind, Transaction } from '@/types';

/**
 * CSV/Excel içe aktarma: saf ve test edilebilir parçalar (dosya okuma ve ağ yok).
 * Akış: baytlar → metin (UTF-8 / Windows-1254) → tablo → başlık + sütun eşleme → satırlar →
 * çift kayıt durumu → RPC.
 */

export type Cell = string | number | boolean | null | undefined;
export type Table = Cell[][];

// ---------- metin çözme ----------

/** Windows-1254 (Türkçe) 0x80–0xFF; bankaların "Excel CSV" dışa aktarımları sık kullanır. */
const CP1254_HIGH =
  '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008d\u008e\u008f\u0090‘’“”•–—˜™š›œ\u009d\u009eŸ' +
  ' ¡¢£¤¥¦§¨©ª«¬­®¯°±²³´µ¶·¸¹º»¼½¾¿' +
  'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏĞÑÒÓÔÕÖ×ØÙÚÛÜİŞß' +
  'àáâãäåæçèéêëìíîïğñòóôõö÷øùúûüışÿ';

function decodeUtf8Strict(bytes: Uint8Array): string | null {
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i];
    let cp: number;
    let n: number;
    if (b < 0x80) {
      cp = b;
      n = 1;
    } else if (b >= 0xc2 && b <= 0xdf) {
      cp = b & 0x1f;
      n = 2;
    } else if (b >= 0xe0 && b <= 0xef) {
      cp = b & 0x0f;
      n = 3;
    } else if (b >= 0xf0 && b <= 0xf4) {
      cp = b & 0x07;
      n = 4;
    } else return null;
    if (i + n > bytes.length) return null;
    for (let k = 1; k < n; k++) {
      const c = bytes[i + k];
      if ((c & 0xc0) !== 0x80) return null;
      cp = (cp << 6) | (c & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

/** Geçerli UTF-8 ise UTF-8 (BOM atılır), değilse Windows-1254. */
export function decodeBytes(bytes: Uint8Array): string {
  const utf8 = decodeUtf8Strict(bytes);
  const text =
    utf8 ??
    Array.from(bytes, (b) => (b < 0x80 ? String.fromCharCode(b) : CP1254_HIGH[b - 0x80])).join('');
  return text.replace(/^﻿/, '');
}

// ---------- CSV ----------

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 20).join('\n');
  let best = ',';
  let bestCount = -1;
  for (const d of [';', ',', '\t', '|']) {
    let count = 0;
    let quoted = false;
    for (const ch of sample) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === d) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

/** RFC 4180 CSV: tırnaklı alanlar, kaçışlı tırnak (""), alan içinde satır sonu. */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): Table {
  const rows: Table = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
}

// ---------- başlık ve eşleme ----------

export type Mapping = {
  date: number | null;
  description: number | null;
  /** Tek işaretli tutar sütunu. */
  amount: number | null;
  /** Ayrı borç (çıkan) / alacak (giren) sütunları. */
  debit: number | null;
  credit: number | null;
  /** İsteğe bağlı tür sütunu (Borç/Alacak, Gider/Gelir, Debit/Credit). */
  type: number | null;
};

const HEADER_WORDS: Record<keyof Mapping, string[]> = {
  date: [
    'tarih',
    'islem tarihi',
    'date',
    'transaction date',
    'posting date',
    'valor',
    'booking date',
  ],
  description: [
    'aciklama',
    'islem aciklamasi',
    'description',
    'detay',
    'details',
    'merchant',
    'payee',
    'memo',
    'narrative',
    'islem',
    'isyeri',
  ],
  amount: ['tutar', 'islem tutari', 'amount', 'miktar', 'tutar (tl)', 'value'],
  debit: ['borc', 'cikan', 'debit', 'withdrawal', 'money out', 'paid out', 'harcama'],
  credit: ['alacak', 'giren', 'credit', 'deposit', 'money in', 'paid in'],
  type: ['tur', 'tip', 'islem turu', 'type', 'borc/alacak', 'b/a', 'dc'],
};

function headerScore(cell: Cell, words: string[]): number {
  const f = foldText(String(cell ?? '')).trim();
  if (!f) return 0;
  if (words.includes(f)) return 3;
  return words.some((w) => f.startsWith(w) || (w.length >= 4 && f.includes(w))) ? 1 : 0;
}

/** Banka dökümlerinde başlık genelde birkaç ön bilgi satırından sonra gelir. */
export function detectHeaderRow(table: Table): number {
  let best = 0;
  let bestScore = 0;
  for (let i = 0; i < Math.min(table.length, 25); i++) {
    const score = table[i].reduce<number>(
      (s, c) => s + Math.max(...Object.values(HEADER_WORDS).map((w) => headerScore(c, w))),
      0
    );
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return bestScore >= 2 ? best : 0;
}

export function guessMapping(header: Cell[]): Mapping {
  const m: Mapping = {
    date: null,
    description: null,
    amount: null,
    debit: null,
    credit: null,
    type: null,
  };
  const taken = new Set<number>();
  // Özgül alanlar önce: "İşlem tarihi" tarihe, "İşlem tutarı" tutara gitsin.
  for (const key of [
    'date',
    'amount',
    'debit',
    'credit',
    'type',
    'description',
  ] as (keyof Mapping)[]) {
    let bestCol: number | null = null;
    let bestScore = 0;
    header.forEach((c, i) => {
      if (taken.has(i)) return;
      const s = headerScore(c, HEADER_WORDS[key]);
      if (s > bestScore) {
        bestScore = s;
        bestCol = i;
      }
    });
    if (bestCol != null) {
      m[key] = bestCol;
      taken.add(bestCol);
    }
  }
  // Hem tek tutar hem borç/alacak bulunduysa ayrık sütunlar önceliklidir.
  if (m.debit != null && m.credit != null) m.amount = null;
  return m;
}

// ---------- tarih ve tutar ----------

export type DateFormat = 'DMY' | 'MDY' | 'YMD';

function isoOf(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Excel seri günü (1900 sistemi) → ISO. */
function excelSerial(n: number): string | null {
  if (n < 20000 || n > 80000) return null;
  return new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
}

export function parseDateCell(v: Cell, format: DateFormat): string | null {
  if (typeof v === 'number') return excelSerial(v);
  const s = String(v ?? '').trim();
  if (!s) return null;
  const parts = /^(\d{1,4})[./\-\s](\d{1,2})[./\-\s](\d{1,4})/.exec(s);
  if (!parts) return null;
  const [a, b, c] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  if (parts[1].length === 4) return isoOf(a, b, c);
  if (format === 'MDY') return isoOf(c, a, b);
  return isoOf(c, b, a);
}

/** Örneklere bakarak tarih biçimini seçer; belirsizse dile göre DMY/MDY. */
export function detectDateFormat(samples: Cell[], locale: 'tr' | 'en'): DateFormat {
  const order: DateFormat[] = locale === 'en' ? ['MDY', 'DMY', 'YMD'] : ['DMY', 'MDY', 'YMD'];
  const values = samples.filter((v) => v != null && String(v).trim() !== '').slice(0, 50);
  let best = order[0];
  let bestOk = -1;
  for (const f of order) {
    const ok = values.filter((v) => parseDateCell(v, f) != null).length;
    if (ok > bestOk) {
      best = f;
      bestOk = ok;
    }
  }
  return best;
}

/** Sütunun ondalık ayırıcısı: "1.234,56" → tr, "1,234.56" → en. */
export function detectNumberLocale(samples: Cell[], fallback: 'tr' | 'en'): 'tr' | 'en' {
  let tr = 0;
  let en = 0;
  for (const v of samples) {
    if (typeof v !== 'string') continue;
    const s = v.replace(/[^\d.,]/g, '');
    if (/,\d{1,2}$/.test(s)) tr++;
    else if (/\.\d{1,2}$/.test(s)) en++;
  }
  return tr === en ? fallback : tr > en ? 'tr' : 'en';
}

/** İşaretli tutar: "-1.234,56 TL", "(12,50)", "12,50-", "+300" → sayı. */
export function parseAmountCell(v: Cell, numberLocale: 'tr' | 'en'): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v ?? '').trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  s = s.replace(/[^\d.,+\-−]/g, '');
  if (/^[-−]/.test(s) || /[-−]$/.test(s)) sign = -sign;
  s = s.replace(/[+\-−]/g, '');
  const n = parseNumber(s, numberLocale);
  return n == null ? null : sign * n;
}

// ---------- satırlar ----------

export type ImportOptions = {
  dateFormat: DateFormat;
  numberLocale: 'tr' | 'en';
  /** Tek tutar sütununda: 'negativeExpense' (banka) | 'positiveExpense' (kredi kartı ekstresi). */
  sign: 'negativeExpense' | 'positiveExpense';
};

export type ImportRow = {
  /** Dosyadaki satır numarası (1'den). */
  line: number;
  date: string;
  /** Pozitif tutar. */
  amount: number;
  kind: CategoryKind;
  description: string;
};

export type RowError = { line: number; reason: 'date' | 'amount' };

const EXPENSE_TYPE = [
  'borc',
  'gider',
  'harcama',
  'cikis',
  'cikan',
  'debit',
  'dr',
  'withdrawal',
  'expense',
];
const INCOME_TYPE = ['alacak', 'gelir', 'giris', 'giren', 'credit', 'cr', 'deposit', 'income'];

export function buildRows(
  table: Table,
  headerRow: number,
  mapping: Mapping,
  opts: ImportOptions
): { rows: ImportRow[]; errors: RowError[] } {
  const rows: ImportRow[] = [];
  const errors: RowError[] = [];
  for (let i = headerRow + 1; i < table.length; i++) {
    const r = table[i];
    const cell = (c: number | null) => (c == null ? undefined : r[c]);
    const date = mapping.date == null ? null : parseDateCell(cell(mapping.date), opts.dateFormat);
    let signed: number | null = null;
    if (mapping.debit != null || mapping.credit != null) {
      const d = parseAmountCell(cell(mapping.debit), opts.numberLocale);
      const c = parseAmountCell(cell(mapping.credit), opts.numberLocale);
      if (d) signed = -Math.abs(d);
      else if (c) signed = Math.abs(c);
    } else if (mapping.amount != null) {
      const a = parseAmountCell(cell(mapping.amount), opts.numberLocale);
      if (a != null) signed = opts.sign === 'positiveExpense' ? -a : a;
    }
    // Özet/toplam satırları gibi tamamen boş tutarlı satırlar sessizce atlanır.
    const description = String(cell(mapping.description) ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!date && signed == null) continue;
    if (!date) {
      errors.push({ line: i + 1, reason: 'date' });
      continue;
    }
    if (signed == null || signed === 0) {
      if (signed == null) errors.push({ line: i + 1, reason: 'amount' });
      continue;
    }
    let kind: CategoryKind = signed < 0 ? 'expense' : 'income';
    if (mapping.type != null) {
      const t = foldText(String(cell(mapping.type) ?? '')).trim();
      if (EXPENSE_TYPE.some((w) => t === w || t.startsWith(w))) kind = 'expense';
      else if (INCOME_TYPE.some((w) => t === w || t.startsWith(w))) kind = 'income';
    }
    rows.push({
      line: i + 1,
      date,
      amount: Math.round(Math.abs(signed) * 100) / 100,
      kind,
      description: description.slice(0, 200),
    });
  }
  return { rows, errors };
}

// ---------- çift kayıt ----------

/**
 * Satırın çift kayıt anahtarı (hash'lenmeden önce). Aynı dosyadaki aynı satırın KAÇINCI tekrarı
 * olduğu sona eklenir: aynı gün aynı tutarlı iki gerçek işlem ayrı anahtar alır, ama aynı dosya
 * (ya da çakışan dönem) tekrar yüklenirse aynı anahtarlar oluşur.
 */
export function importKeys(rows: readonly ImportRow[], accountId: string): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const base = [
      accountId,
      r.date,
      Math.round(r.amount * 100),
      r.kind,
      foldText(r.description)
        .replace(/[^a-z0-9]+/g, ' ')
        .trim(),
    ].join('|');
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}#${n}`;
  });
}

export type DuplicateStatus =
  /** Bu satır daha önce içe aktarılmış (kesin): gönderilmez. */
  | 'imported'
  /** Aynı hesapta aynı gün, aynı tutar ve yönde elle girilmiş bir işlem var: varsayılan seçilmez. */
  | 'likely'
  /** ±1 gün içinde benzer işlem var: seçili gelir, uyarı gösterilir. */
  | 'possible'
  | 'new';

const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

/**
 * Mevcut işlemlerle karşılaştırma. Eşleşme BİREBİR yapılır: uygulamada tek kahve kaydı varken
 * dosyadaki iki kahveden yalnızca biri "likely" olur; gerçek işlemler toplu elenmez.
 */
export function duplicateStatuses(
  rows: readonly ImportRow[],
  hashes: readonly string[],
  existing: readonly (Pick<Transaction, 'id' | 'date' | 'amount' | 'kind' | 'accountId'> & {
    importHash?: string | null;
  })[],
  accountId: string,
  /** Hesabı boş (eski) işlemler bu hesaba ait sayılır mı (para biriminin varsayılan hesabı). */
  includeUnassigned: boolean
): DuplicateStatus[] {
  const importedHashes = new Set(existing.map((t) => t.importHash).filter(Boolean) as string[]);
  const pool = existing.filter(
    (t) =>
      !t.importHash && (t.accountId === accountId || (includeUnassigned && t.accountId == null))
  );
  const used = new Set<string>();
  const statuses: DuplicateStatus[] = rows.map((_, i) =>
    importedHashes.has(hashes[i]) ? 'imported' : 'new'
  );
  const cents = (n: number) => Math.round(n * 100);
  // Önce tam gün eşleşmeleri, sonra ±1 gün (aynı işlem iki kez eşleşmez).
  for (const window of [0, 1]) {
    rows.forEach((r, i) => {
      if (statuses[i] !== 'new') return;
      const match = pool.find(
        (t) =>
          !used.has(t.id) &&
          t.kind === r.kind &&
          cents(t.amount) === cents(r.amount) &&
          Math.abs(dayDiff(t.date, r.date)) === window
      );
      if (match) {
        used.add(match.id);
        statuses[i] = window === 0 ? 'likely' : 'possible';
      }
    });
  }
  return statuses;
}
