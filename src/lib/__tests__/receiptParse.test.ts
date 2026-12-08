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
      note: 'Migros Ticaret A.ş.',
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

  it('boş metin', () => {
    expect(parseReceiptText([], ctx)).toEqual({ kind: 'expense', note: '' });
  });
});
