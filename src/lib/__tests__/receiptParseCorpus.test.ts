import { parseReceiptText } from '@/lib/receiptParse';

import { RECEIPT_CORPUS, TODAY, type ReceiptCase } from './fixtures/receiptCorpus';

const run = (c: ReceiptCase, blocks: string[] = c.blocks) =>
  parseReceiptText(blocks, { locale: c.locale, today: TODAY });

/** Deterministik karıştırma (OCR blok sırası keyfidir). */
function shuffle<T>(xs: readonly T[], seed: number): T[] {
  const out = [...xs];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** OCR gürültüsü: Türkçe aksanlar düşer, '*' yerine '+' okunur. */
const PLAIN: Record<string, string> = { İ: 'I', ı: 'i', Ş: 'S', ş: 's', Ğ: 'G', ğ: 'g' };
const noisy = (blocks: readonly string[]) =>
  blocks.map((b) =>
    b
      .replace(/[İıŞşĞğ]/g, (ch) => PLAIN[ch])
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/\*/g, '+')
  );

describe('fiş korpusu', () => {
  describe.each(RECEIPT_CORPUS.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    it('toplam, para birimi, tarih, işyeri, güven', () => {
      const r = run(c);
      expect(r.amount).toBe(c.amount);
      if (c.currency !== undefined) expect(r.currency).toBe(c.currency ?? undefined);
      if (c.date !== undefined) expect(r.date).toBe(c.date ?? undefined);
      if (c.note !== undefined) expect(r.note).toBe(c.note);
      if (c.certain === true) expect(r.amountUncertain).toBeUndefined();
      if (c.certain === false) expect(r.amountUncertain).toBe(true);
    });

    it('bloklar karışık sırada da aynı toplam', () => {
      for (const seed of [1, 7, 42]) {
        const r = run(c, shuffle(c.blocks, seed));
        expect({ seed, amount: r.amount, currency: r.currency }).toEqual({
          seed,
          amount: c.amount,
          currency: c.currency === undefined ? r.currency : (c.currency ?? undefined),
        });
      }
    });

    it('OCR gürültüsünde (aksansız, "+" yıldız) aynı toplam', () => {
      const r = run(c, noisy(c.blocks));
      expect(r.amount).toBe(c.amount);
      if (c.currency !== undefined) expect(r.currency).toBe(c.currency ?? undefined);
    });
  });
});

describe('işyeri: bilinen zincirler OCR hatalarına dayanıklı', () => {
  const merchant = (blocks: string[]) => parseReceiptText(blocks, { locale: 'tr', today: TODAY }).note;

  it.each([
    [['Fatur aAdres https://fatura al01 com tr'], 'A101'],
    [['A1O1 YENİ MAĞAZACILIK'], 'A101'],
    [['www.a101.com.tr'], 'A101'],
    [['BIM BIRLESIK MAGAZALAR'], 'BİM'],
    [['SOK MARKETLER TIC. A.S.'], 'ŞOK'],
    [['5M MIGROS'], 'Migros'],
    [['MlGROS TICARET'], 'Migros'],
    [['CARREFOURSA'], 'CarrefourSA'],
    [['MACROFOOD'], 'Macrofood'],
    [['METRO GROSMARKET'], 'Metro'],
    [['BİZİM TOPTAN SATIŞ MAĞAZALARI'], 'Bizim Toptan'],
    [['WATSONS'], 'Watsons'],
    [['ROSSMANN'], 'Rossmann'],
    [['LC WAIKIKI MAĞAZACILIK'], 'LC Waikiki'],
    [['DEFACTO'], 'DeFacto'],
    [['KOTON'], 'Koton'],
    [['BURGER KING'], 'Burger King'],
    [["McDONALD'S"], "McDonald's"],
    [['PETROL OFİSİ'], 'Petrol Ofisi'],
    [['TotalEnergies İstasyon'], 'Total'],
    [['BP PETROLLERI'], 'BP'],
    [['ALDI SÜD'], 'Aldi'],
    [['EDEKA Center'], 'Edeka'],
    [['Kaufland'], 'Kaufland'],
    [['WAL*MART'], 'Walmart'],
    [['TARGET'], 'Target'],
  ])('%j → %s', (blocks, name) => {
    expect(merchant(blocks)).toBe(name);
  });

  it('ortak sözcükler zincir sanılmaz: TOTAL etiketi, kasiyer ONUR, adres SOK., "gratis" ürün', () => {
    expect(merchant(['KÖŞE MARKET', 'TOTAL 12,50'])).toBe('Köşe Market');
    expect(merchant(['KÖŞE MARKET', 'KASİYER: ONUR'])).toBe('Köşe Market');
    expect(merchant(['KÖŞE MARKET', 'GÜL SOK. NO:3'])).toBe('Köşe Market');
    expect(merchant(['KÖŞE MARKET', 'POŞET GRATIS 0,00'])).toBe('Köşe Market');
  });

  it('zincir yoksa ürün satırları işyeri sayılmaz; emin değilse boş', () => {
    expect(merchant(['LUG PEYN', '125 G BAHARATLI', 'PINAR SOSIS 170G', 'TOPLAM *99,00'])).toBe('');
    expect(merchant(['EKMEK', '*10,00', 'TOPLAM *10,00'])).toBe('');
  });
});

describe('tarih biçimleri', () => {
  const date = (line: string, locale: 'tr' | 'en' = 'tr') =>
    parseReceiptText(['X', line, locale === 'en' ? 'Total 10.00' : 'TOPLAM 10,00'], { locale, today: TODAY })
      .date;

  it.each([
    ['05.12.2026', '2026-12-05'],
    ['05/12/26', '2026-12-05'],
    ['2026-12-05', '2026-12-05'],
    ['09 ARA 2026', '2026-12-09'],
    ['9 Aralık 2026 Çarşamba', '2026-12-09'],
    ['9. Dezember 2026', '2026-12-09'],
    ['09-Dec-2026', '2026-12-09'],
    ['3 de diciembre de 2026', '2026-12-03'],
    ['15 NOV 26', '2026-11-15'],
  ])('%s → %s', (line, iso) => {
    expect(date(line)).toBe(iso);
  });

  it('EN: "Dec 9, 2026", ABD ay/gün, gün > 12 ise gün/ay', () => {
    expect(date('Dec 9, 2026', 'en')).toBe('2026-12-09');
    expect(date('December 1st, 2026', 'en')).toBe('2026-12-01');
    expect(date('12/03/2026', 'en')).toBe('2026-12-03');
    expect(date('25/11/2026', 'en')).toBe('2026-11-25');
  });

  it('gelecek tarih ve ürün adındaki ay benzeri sözcük yok sayılır', () => {
    expect(date('10.12.2026')).toBeUndefined();
    expect(date('2 MAYONEZ 12,00')).toBeUndefined();
  });
});

describe('para birimi', () => {
  const cur = (blocks: string[], locale: 'tr' | 'en' = 'en') =>
    parseReceiptText(blocks, { locale, today: TODAY }).currency;

  it('sembol ve ISO kodları', () => {
    expect(cur(['TOTAL CHF 12.50'])).toBe('CHF');
    expect(cur(['RAZEM 23,40 zł'])).toBe('PLN');
    expect(cur(['TOPLAM ₺85,00'])).toBe('TRY');
  });

  it('"TRY OUR NEW..." ya da adresteki "CAD 12" para birimi sayılmaz', () => {
    expect(cur(['TRY OUR NEW BURGER', 'Total 9.99'])).toBeUndefined();
    expect(cur(['ATATURK CAD 12', 'TOPLAM 9,99'], 'tr')).toBe('TRY');
  });
});
