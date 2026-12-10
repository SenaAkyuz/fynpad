import { parseMoneyToken, parseReceiptText } from '@/lib/receiptParse';

const ctx = { locale: 'tr' as const, today: '2026-12-08' };

describe('parseMoneyToken', () => {
  it('TR/EN biçimleri', () => {
    expect(parseMoneyToken('*1.250,50')).toBe(1250.5);
    expect(parseMoneyToken('1,250.50')).toBe(1250.5);
    expect(parseMoneyToken('12.50')).toBe(12.5);
    expect(parseMoneyToken('125')).toBeNull();
  });
});

describe('parseReceiptText', () => {
  it('TR market fişi: toplam, tarih, işyeri; KDV ve nakit satırları toplam sayılmaz', () => {
    const r = parseReceiptText(
      [
        'MİGROS TİCARET A.Ş.\nKADIKÖY ŞUBESİ',
        'TEL: 0216 123 45 67',
        'TARİH: 05.12.2026  SAAT: 14:32',
        'EKMEK *15,00\nSÜT *42,50\nPEYNİR *185,90',
        'TOPKDV *12,30',
        'TOPLAM *243,40',
        'NAKİT *300,00\nPARA ÜSTÜ *56,60',
      ],
      ctx
    );
    expect(r).toEqual({
      kind: 'expense',
      amount: 243.4,
      date: '2026-12-05',
      note: 'Migros',
      currency: 'TRY',
    });
  });

  it('değer etiketin altındaki satırda; genel toplam önceliklidir; para birimi', () => {
    const r = parseReceiptText(
      ['Kahve Dünyası', 'ARA TOPLAM', '180,00 TL', 'İNDİRİM 20,00', 'GENEL TOPLAM', '160,00 TL'],
      ctx
    );
    expect(r.amount).toBe(160);
    expect(r.currency).toBe('TRY');
    expect(r.note).toBe('Kahve Dünyası');
  });

  it('EN fiş: ay/gün, subtotal ve tax hariç', () => {
    const r = parseReceiptText(
      [
        'BLUE BOTTLE COFFEE',
        '12/03/2026 9:41 AM',
        'Latte 5.50',
        'Subtotal 11.00',
        'Tax 0.98',
        'TOTAL $11.98',
      ],
      { locale: 'en', today: '2026-12-08' }
    );
    expect(r).toMatchObject({ amount: 11.98, date: '2026-12-03', currency: 'USD' });
  });

  it('gelecek tarih ve anahtar sözcük yoksa: en büyük ondalıklı tutar', () => {
    const r = parseReceiptText(['Büfe', '31.12.2026', 'Tost 60,00', 'Ayran 25,00', '85,00'], ctx);
    expect(r.date).toBeUndefined();
    expect(r.amount).toBe(85);
  });

  it('uzun market fişi, sütunlar ayrı bloklarda: ara toplam değil nakit − para üstü ile doğrulanan toplam', () => {
    const r = parseReceiptText(
      [
        'A101 YENİ MAĞAZACILIK A.Ş.',
        'TARİH: 06.12.2026 SAAT: 18:05',
        'DOMATES KG *48,90\nSÜT 1L *39,50\nDETERJAN *329,95\nPEYNİR *348,40',
        'ARA TOPLAM\nİNDİRİM\nTOPKDV\nTOPLAM\nNAKİT\nPARA ÜSTÜ',
        '*766,75\n-20,00\n*58,12\n*746,75\n*750,00\n*3,25',
      ],
      ctx
    );
    expect(r.amount).toBe(746.75);
    expect(r.amountUncertain).toBeUndefined();
  });

  it('TOPLAM etiketi yanlış satırla eşlense bile aritmetik doğru toplamı seçer ve emin olmaz', () => {
    const r = parseReceiptText(
      ['MARKET', 'TOPLAM', '*766,75', 'İNDİRİM *20,00', 'NAKİT *750,00', 'PARA ÜSTÜ *3,25'],
      ctx
    );
    expect(r.amount).toBe(746.75);
    expect(r.amountUncertain).toBe(true);
  });

  it('kartla ödeme: TOPLAM ve kart tutarı aynı; KDV ve ürün fiyatları toplam sayılmaz', () => {
    const r = parseReceiptText(
      ['ŞOK MARKETLER', 'EKMEK *10,00', 'KDV %1 *0,10', 'TOPLAM *1.249,90', 'KREDİ KARTI *1.249,90'],
      ctx
    );
    expect(r).toMatchObject({ amount: 1249.9 });
    expect(r.amountUncertain).toBeUndefined();
  });

  it('e-arşiv: mal hizmet toplamı ve iskonto; ödenecek tutar', () => {
    const r = parseReceiptText(
      [
        'Mal Hizmet Toplam Tutarı 500,00 TL',
        'Toplam İskonto 50,00 TL',
        'Hesaplanan KDV (%20) 90,00 TL',
        'Vergiler Dahil Toplam Tutar 540,00 TL',
        'Ödenecek Tutar 540,00 TL',
      ],
      ctx
    );
    expect(r.amount).toBe(540);
    expect(r.amountUncertain).toBeUndefined();
  });

  it('EN: cash tendered and change due', () => {
    const r = parseReceiptText(
      ['CORNER DELI', 'Subtotal 18.50', 'Tax 1.48', 'Total 19.98', 'Cash 20.00', 'Change 0.02'],
      { locale: 'en', today: '2026-12-08' }
    );
    expect(r.amount).toBe(19.98);
    expect(r.amountUncertain).toBeUndefined();
  });

  it('kanıt yoksa en büyük tutar seçilir ama emin olunmaz', () => {
    const r = parseReceiptText(['Büfe', 'Tost 60,00', 'Ayran 25,00'], ctx);
    expect(r.amount).toBe(60);
    expect(r.amountUncertain).toBe(true);
  });

  it('A101 bilgi fişi, bloklar karışık sırada: TOPLAM 746,75 (ara toplam ve indirimli), para birimi TL', () => {
    const r = parseReceiptText(
      [
        'A101',
        'YENİ MAĞAZACILIK A.Ş.',
        'BİLGİ FİŞİ',
        'PINAR SÜT 1L %01 *39,50\nDETERJAN %20 *329,95',
        '*746,75\n*7,55\n*766,75',
        'Ürün İndirimleri\nPINAR1L%1Y.SÜT (1)38567 *20,00-',
        'TOPLAM\nTOPKDV\nARA TOP.',
        'NAKİT *750,00',
        'PARA ÜSTÜ',
        '*3,25',
      ],
      ctx
    );
    expect(r.amount).toBe(746.75);
    expect(r.currency).toBe('TRY');
  });

  it('OCR para üstü ya da nakit etiketini kaçırsa da ödenen nakit (750) toplam sayılmaz', () => {
    // iPhone'da "PARA ÜSTÜ" okunamadı: 746,75 + 3,25 = 750 "ürün toplamı" sanılıyordu.
    const cases = [
      ['A101', 'TOPLAM', '*746,75', 'NAKİT', '*750,00', 'PARA', '*3,25'],
      ['A101', 'TOPLAM', '*746,75', '*750,00', 'PARA ÜSTÜ', '*3,25'],
      ['A101', 'TOPLAM *746,75', 'NAKİT *750,00', 'PARA ÜSTÜ *3,25'],
      ['A101', 'TOPLAM', 'NAKİT', 'PARA ÜSTÜ', '*746,75', '*750,00', '*3,25'],
      ['A101', 'SÜT *39,50', 'DETERJAN *329,95', 'PEYNİR *397,30', 'İNDİRİM *20,00-', 'TOPKDV *7,55', 'TOPLAM *746,75', 'NAKİT *750,00', '*3,25'],
    ];
    for (const c of cases) expect(parseReceiptText(c, ctx).amount).toBe(746.75);
  });

  it('para birimi yazmayan Türkçe fiş TL sayılır; EN fiş para birimi tahmin edilmez', () => {
    expect(parseReceiptText(['BÜFE', 'TOPLAM *85,00', 'KDV *0,85'], ctx).currency).toBe('TRY');
    expect(
      parseReceiptText(['CORNER DELI', 'Total 19.98'], { locale: 'en', today: '2026-12-08' }).currency
    ).toBeUndefined();
  });

  it('boş metin', () => {
    expect(parseReceiptText([], ctx)).toEqual({ kind: 'expense', note: '' });
  });
});

describe('yabancı fişte para birimi otomatik (sembolsüz da)', () => {
  const run = (lines: string[], locale: 'tr' | 'en' = 'tr') =>
    parseReceiptText([lines.join('\n')], { locale, today: '2026-12-10' });
  it.each([
    [
      'ABD, $ yok (sales tax, kart)',
      ['TARGET', '11/28/26', 'SHAMPOO 8.99', 'SUBTOTAL 8.99', 'SALES TAX 0.74', 'TOTAL 9.73', 'MASTERCARD 9.73'],
      { amount: 9.73, currency: 'USD', date: '2026-11-28', note: 'Target' },
    ],
    [
      'İngiltere, £ yok (VAT + London, gg/aa)',
      ['Pret A Manger', 'London', 'Flat White 3.45', 'Croissant 2.10', 'Total 5.55', 'VAT 0.93', '01/12/2026'],
      { amount: 5.55, currency: 'GBP', date: '2026-12-01' },
    ],
    [
      'Almanya EUR',
      ['REWE Markt GmbH', 'Milch 1,19 EUR', 'Brot 2,49 EUR', 'SUMME EUR 3,68', '03.12.2026 18:01'],
      { amount: 3.68, currency: 'EUR', date: '2026-12-03' },
    ],
    [
      'ABD nakit + para üstü',
      ['STARBUCKS', 'Latte 5.25', 'Muffin 3.50', 'Total $8.75', 'Cash $10.00', 'Change $1.25', 'Dec 7, 2026'],
      { amount: 8.75, currency: 'USD', date: '2026-12-07', note: 'Starbucks' },
    ],
    ['Japonya, küsuratsız yen', ['LAWSON', 'TOTAL ¥1,280', '2026/12/01'], { amount: 1280, currency: 'JPY' }],
    ['Kore, küsuratsız won', ['GS25', 'TOTAL ₩12,000', '2026-12-01'], { amount: 12000, currency: 'KRW' }],
    ['İsviçre CHF', ['MIGROS', 'Total CHF 12.50', '02.12.2026'], { amount: 12.5, currency: 'CHF' }],
  ] as const)('%s', (_n, lines, expected) => {
    expect(run([...lines])).toMatchObject(expected);
    // Uygulama dili Türkçe olsa da fişin kendi para birimi seçilir.
    expect(run([...lines], 'en').currency).toBe(expected.currency);
  });
});
