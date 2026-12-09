import { parseReceiptText } from '@/lib/receiptParse';

/**
 * Üretilmiş fişlerle dayanıklılık testi: rastgele ürünler, indirim, vergi, kart ya da nakit +
 * para üstü, puan satırı; OCR'nin verebileceği farklı blok düzenleri ve gürültü. Asıl şart:
 * yanlış bir toplam asla "emin" olarak döndürülmez (kullanıcı uyarılmadan yanlış tutar).
 */

/** Deterministik PRNG (mulberry32). */
function prng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TR_ITEMS = ['EKMEK', 'SÜT 1L', 'PEYNİR 500G', 'DOMATES KG', 'ÇAY 1000G', 'DETERJAN', 'MAKARNA', 'YOĞURT', 'ZEYTİN', 'ŞAMPUAN', 'KOLA 2,5L', 'CİPS', 'SU 5L', 'YUMURTA 10LU'];
const EN_ITEMS = ['MILK', 'BREAD', 'EGGS', 'BANANAS', 'CHEESE', 'COFFEE', 'APPLES', 'PASTA', 'SOAP', 'CHIPS'];
const MODES = ['same', 'sameShuffled', 'twoCol', 'columnsSplit', 'singleOrdered', 'singleShuffled'] as const;
type Mode = (typeof MODES)[number];

function money(c: number, tr: boolean): string {
  const s = (c / 100).toFixed(2);
  if (!tr) return s;
  const [i, d] = s.split('.');
  return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`;
}

function generate(rnd: () => number): { blocks: string[]; total: number; mode: Mode } {
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]) => xs[ri(0, xs.length - 1)];
  const shuffle = <T,>(xs: readonly T[]) => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = ri(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const tr = rnd() < 0.6;
  const star = tr && rnd() < 0.7 ? '*' : '';
  type Row = [label: string, cents: number, negative?: boolean];
  const items: Row[] = Array.from({ length: ri(1, 8) }, () => [
    pick(tr ? TR_ITEMS : EN_ITEMS),
    ri(100, tr ? 50000 : 5000),
  ]);
  const sub = items.reduce((a, r) => a + r[1], 0);
  const rows: Row[] = [...items];
  const disc = rnd() < 0.3 && sub > 1000 ? ri(50, Math.floor(sub / 4)) : 0;
  // TR: KDV fiyata dahil; EN: vergi ara toplama eklenir.
  const tax = Math.round((sub - disc) * (tr ? 0.08 : 0.07));
  const total = sub - disc + (tr ? 0 : tax);
  if (disc || rnd() < 0.4) rows.push([tr ? 'ARA TOPLAM' : 'SUBTOTAL', sub]);
  if (disc) rows.push([tr ? 'İNDİRİM' : 'DISCOUNT', disc, true]);
  if (rnd() < 0.8) rows.push([tr ? 'TOPKDV' : 'TAX', tax]);
  rows.push([tr ? 'TOPLAM' : 'TOTAL', total]);
  if (rnd() < 0.5) rows.push([tr ? 'KREDİ KARTI' : 'VISA', total]);
  else {
    const paid = Math.ceil((total + 1) / 5000) * 5000;
    rows.push([tr ? 'NAKİT' : 'CASH', paid], [tr ? 'PARA ÜSTÜ' : 'CHANGE', paid - total]);
  }
  if (rnd() < 0.2) rows.push([tr ? 'KAZANILAN PUAN' : 'POINTS EARNED', ri(100, 3000)]);

  const val = (r: Row) => `${r[2] ? '-' : star}${money(r[1], tr)}`;
  const header = [tr ? 'ÖRNEK MARKET' : 'SAMPLE STORE', tr ? 'TARİH: 05.12.2026' : '12/05/2026'];
  const sameLine = rows.map((r) => `${r[0]} ${val(r)}`);
  const k = items.length;
  const mode = pick(MODES);
  let blocks: string[] = {
    same: () => [...header, ...sameLine],
    sameShuffled: () => shuffle([...header, ...sameLine]),
    twoCol: () => [...header, rows.map((r) => r[0]).join('\n'), rows.map(val).join('\n')],
    columnsSplit: () => [
      ...header,
      ...sameLine.slice(0, k),
      rows.slice(k).map((r) => r[0]).join('\n'),
      rows.slice(k).map(val).join('\n'),
    ],
    singleOrdered: () => [...header, ...rows.map((r) => r[0]), ...rows.map(val)],
    singleShuffled: () => shuffle([...header, ...rows.map((r) => r[0]), ...rows.map(val)]),
  }[mode]();
  if (rnd() < 0.3) blocks = blocks.map((b) => b.replace(/\*/g, () => pick(['+', 't', '*'])));
  if (rnd() < 0.3) {
    blocks = blocks.map((b) => b.replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, ''));
  }
  return { blocks, total, mode };
}

describe('üretilmiş fişler', () => {
  const rnd = prng(20261209);
  const stats = Object.fromEntries(MODES.map((m) => [m, { n: 0, ok: 0, confidentWrong: 0 }]));
  for (let k = 0; k < 2400; k++) {
    const { blocks, total, mode } = generate(rnd);
    const r = parseReceiptText(blocks, { locale: 'tr', today: '2026-12-09' });
    const ok = r.amount != null && Math.round(r.amount * 100) === total;
    stats[mode].n++;
    if (ok) stats[mode].ok++;
    else if (!r.amountUncertain) stats[mode].confidentWrong++;
  }

  it('yanlış toplam hiçbir düzende "emin" döndürülmez', () => {
    for (const m of MODES) expect({ mode: m, confidentWrong: stats[m].confidentWrong }).toEqual({ mode: m, confidentWrong: 0 });
  });

  it('isabet: satır/sütun düzenlerinde ~%100, tek satırlık karışık bloklarda ≥ %95', () => {
    for (const m of ['same', 'sameShuffled', 'twoCol', 'columnsSplit', 'singleOrdered'] as const) {
      expect({ mode: m, rate: stats[m].ok / stats[m].n >= 0.99 }).toEqual({ mode: m, rate: true });
    }
    expect(stats.singleShuffled.ok / stats.singleShuffled.n).toBeGreaterThanOrEqual(0.95);
  });
});
