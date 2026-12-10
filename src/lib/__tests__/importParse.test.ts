import {
  buildRows,
  decodeBytes,
  detectDateFormat,
  detectHeaderRow,
  detectNumberLocale,
  duplicateStatuses,
  guessMapping,
  importKeys,
  parseAmountCell,
  parseCsv,
  parseDateCell,
  type ImportRow,
} from '@/lib/importParse';

describe('decodeBytes', () => {
  it('UTF-8 (BOM atılır)', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from('Açıklama;Tutar', 'utf8')]);
    expect(decodeBytes(bytes)).toBe('Açıklama;Tutar');
  });
  it('geçersiz UTF-8 → Windows-1254', () => {
    // "Şişli Ğ" cp1254: Þ=0xDE→Ş, ý=0xFD→ı, ð... ; ş=0xFE, ı=0xFD, Ğ=0xD0
    const bytes = new Uint8Array([0xde, 0x69, 0xfe, 0x6c, 0x69, 0x20, 0xd0, 0x20, 0xfd]);
    expect(decodeBytes(bytes)).toBe('Şişli Ğ ı');
  });
});

describe('parseCsv', () => {
  it('noktalı virgül, tırnak, kaçış ve satır içi yeni satır', () => {
    const t = parseCsv(
      'Tarih;Açıklama;Tutar\r\n01.12.2026;"Migros; Kadıköy";-1.250,50\n02.12.2026;"Çok ""özel""\nnot";300\n\n'
    );
    expect(t).toEqual([
      ['Tarih', 'Açıklama', 'Tutar'],
      ['01.12.2026', 'Migros; Kadıköy', '-1.250,50'],
      ['02.12.2026', 'Çok "özel"\nnot', '300'],
    ]);
  });
  it('virgül ayırıcı otomatik', () => {
    expect(parseCsv('Date,Description,Amount\n12/01/2026,Coffee,-4.50')[1]).toEqual([
      '12/01/2026',
      'Coffee',
      '-4.50',
    ]);
  });
});

describe('başlık ve eşleme', () => {
  it('ön bilgi satırlarından sonra başlık bulunur; borç/alacak sütunları', () => {
    const table = parseCsv(
      'Hesap No;TR12 0001\nDönem;Aralık 2026\n\nİşlem Tarihi;Açıklama;Borç;Alacak;Bakiye\n01.12.2026;Kira;15.000,00;;5.000,00'
    );
    const h = detectHeaderRow(table);
    expect(h).toBe(2);
    expect(guessMapping(table[h])).toEqual({
      date: 0,
      description: 1,
      amount: null,
      debit: 2,
      credit: 3,
      type: null,
    });
  });
  it('tek tutar sütunu (EN)', () => {
    expect(guessMapping(['Date', 'Description', 'Amount', 'Balance'])).toMatchObject({
      date: 0,
      description: 1,
      amount: 2,
    });
  });
});

describe('tarih ve tutar', () => {
  it('biçim tespiti', () => {
    expect(detectDateFormat(['13.12.2026', '01.12.2026'], 'en')).toBe('DMY');
    expect(detectDateFormat(['12/13/2026', '12/01/2026'], 'tr')).toBe('MDY');
    expect(detectDateFormat(['2026-12-01'], 'tr')).toBe('DMY'); // YMD her biçimde okunur
    expect(parseDateCell('2026-12-01', 'DMY')).toBe('2026-12-01');
    expect(parseDateCell('31.02.2026', 'DMY')).toBeNull();
    expect(parseDateCell(46357, 'DMY')).toBe('2026-12-01'); // Excel seri günü
    expect(parseDateCell('05/12/26 14:30', 'DMY')).toBe('2026-12-05');
  });
  it('tutar biçimleri', () => {
    expect(detectNumberLocale(['-1.250,50', '300,00'], 'en')).toBe('tr');
    expect(detectNumberLocale(['-1,250.50', '4.50'], 'tr')).toBe('en');
    expect(parseAmountCell('-1.250,50 TL', 'tr')).toBe(-1250.5);
    expect(parseAmountCell('(12,50)', 'tr')).toBe(-12.5);
    expect(parseAmountCell('12,50-', 'tr')).toBe(-12.5);
    expect(parseAmountCell('+300', 'tr')).toBe(300);
    expect(parseAmountCell('$1,250.00', 'en')).toBe(1250);
    expect(parseAmountCell(-4.5, 'en')).toBe(-4.5);
    expect(parseAmountCell('', 'tr')).toBeNull();
  });
});

describe('buildRows', () => {
  const opts = {
    dateFormat: 'DMY' as const,
    numberLocale: 'tr' as const,
    sign: 'negativeExpense' as const,
  };
  it('işaret ve tür; hatalı satırlar raporlanır, toplam satırı atlanır', () => {
    const table = parseCsv(
      'Tarih;Açıklama;Tutar\n01.12.2026;Migros;-250,00\n02.12.2026;Maaş;45.000,00\nxx;Bozuk;10\n03.12.2026;Tutar yok;abc\n;TOPLAM;\n04.12.2026;Sıfır;0'
    );
    const { rows, errors } = buildRows(table, 0, guessMapping(table[0]), opts);
    expect(rows).toEqual([
      { line: 2, date: '2026-12-01', amount: 250, kind: 'expense', description: 'Migros' },
      { line: 3, date: '2026-12-02', amount: 45000, kind: 'income', description: 'Maaş' },
    ]);
    expect(errors).toEqual([
      { line: 4, reason: 'date' },
      { line: 5, reason: 'amount' },
    ]);
  });
  it('kredi kartı ekstresi: pozitif = harcama; tür sütunu önceliklidir', () => {
    const table = parseCsv(
      'Tarih;Açıklama;Tutar;Tip\n01.12.2026;Market;250;\n02.12.2026;İade;80;Alacak'
    );
    const { rows } = buildRows(table, 0, guessMapping(table[0]), {
      ...opts,
      sign: 'positiveExpense',
    });
    expect(rows.map((r) => r.kind)).toEqual(['expense', 'income']);
  });
});

describe('çift kayıt', () => {
  const row = (date: string, amount: number, d = 'Kahve'): ImportRow => ({
    line: 1,
    date,
    amount,
    kind: 'expense',
    description: d,
  });
  it('aynı gün aynı tutarlı iki gerçek işlem farklı anahtar alır; yeniden yükleme aynı anahtarları üretir', () => {
    const rows = [row('2026-12-01', 45), row('2026-12-01', 45), row('2026-12-02', 45)];
    const k1 = importKeys(rows, 'acc');
    expect(new Set(k1).size).toBe(3);
    expect(k1[0].endsWith('#1')).toBe(true);
    expect(k1[1].endsWith('#2')).toBe(true);
    expect(importKeys(rows, 'acc')).toEqual(k1);
    expect(importKeys(rows, 'other')[0]).not.toBe(k1[0]);
  });
  it('elle girilmiş işlemlerle birebir eşleşme; zaten aktarılmış kesin atlanır', () => {
    const rows = [
      row('2026-12-01', 45),
      row('2026-12-01', 45),
      row('2026-12-03', 99),
      row('2026-12-05', 10),
    ];
    const hashes = ['h1', 'h2', 'h3', 'h4'];
    const existing = [
      { id: 't1', date: '2026-12-01', amount: 45, kind: 'expense' as const, accountId: 'acc' },
      { id: 't2', date: '2026-12-04', amount: 99, kind: 'expense' as const, accountId: null },
      {
        id: 't3',
        date: '2026-12-05',
        amount: 10,
        kind: 'expense' as const,
        accountId: 'acc',
        importHash: 'h4',
      },
      { id: 't4', date: '2026-12-01', amount: 45, kind: 'expense' as const, accountId: 'başka' },
    ];
    expect(duplicateStatuses(rows, hashes, existing, 'acc', true)).toEqual([
      'likely', // t1 ile
      'new', // tek kahve kaydı vardı: ikinci gerçek kahve elenmez
      'possible', // t2 (hesapsız, ±1 gün)
      'imported',
    ]);
    // Hesapsız eski işlemler bu hesaba sayılmıyorsa t2 eşleşmez.
    expect(duplicateStatuses(rows, hashes, existing, 'acc', false)[2]).toBe('new');
  });
});
