import { buildCategoryModel, suggestCategory } from '@/lib/categorySuggest';
import { parseNumber, parseTransactionText, type ParseContext } from '@/lib/textParse';
import type { Category } from '@/types';

// 2026-12-08 bir Salı.
const TODAY = '2026-12-08';
const tr: ParseContext = { locale: 'tr', today: TODAY };
const en: ParseContext = { locale: 'en', today: TODAY };

describe('parseNumber', () => {
  it.each([
    ['250', 'tr', 250],
    ['1.250', 'tr', 1250],
    ['1.250', 'en', 1.25],
    ['1,250', 'en', 1250],
    ['1,250', 'tr', 1.25],
    ['12,5', 'tr', 12.5],
    ['12.50', 'en', 12.5],
    ['1.250,75', 'tr', 1250.75],
    ['1,250.75', 'en', 1250.75],
    ['1.000.000', 'tr', 1000000],
  ] as const)('%s (%s) → %d', (s, loc, v) => {
    expect(parseNumber(s, loc)).toBe(v);
  });
  it('geçersiz biçimler', () => {
    expect(parseNumber('1.2.3', 'tr')).toBeNull();
    expect(parseNumber('12.', 'tr')).toBeNull();
    expect(parseNumber('abc', 'tr')).toBeNull();
  });
});

describe('parseTransactionText (TR)', () => {
  it('dün 250 tl migros', () => {
    expect(parseTransactionText('dün 250 tl migros', tr)).toEqual({
      amount: 250,
      currency: 'TRY',
      date: '2026-12-07',
      note: 'Migros',
    });
  });
  it('ekli tutar ve sembol: 1.250,50₺ markette', () => {
    const r = parseTransactionText('markette 1.250,50₺ harcadım', tr);
    expect(r).toMatchObject({ amount: 1250.5, currency: 'TRY', kind: 'expense', note: 'Markette' });
  });
  it('maaş geliri ve ay adlı tarih', () => {
    const r = parseTransactionText('maaş 45.000 tl 1 aralık', tr);
    expect(r).toMatchObject({ amount: 45000, currency: 'TRY', kind: 'income', date: '2026-12-01' });
    expect(r.note).toBe('Maaş');
  });
  it('gelecekteki ay → geçen yıl', () => {
    expect(parseTransactionText('15 mart 300 tl', tr).date).toBe('2026-03-15');
    expect(parseTransactionText('20 aralık kira 9000', tr).date).toBe('2025-12-20');
  });
  it('"2 bin" çarpanı ve dolar', () => {
    expect(parseTransactionText('2 bin dolar laptop', tr)).toMatchObject({
      amount: 2000,
      currency: 'USD',
      note: 'Laptop',
    });
  });
  it('sayısal tarih ile tutar ayrımı', () => {
    expect(parseTransactionText('03.12 450 tl yakıt', tr)).toMatchObject({
      amount: 450,
      date: '2026-12-03',
      note: 'Yakıt',
    });
    // Tek sayı varsa tutardır.
    expect(parseTransactionText('kahve 12.50', tr).amount).toBe(12.5);
  });
  it('gün adı: en yakın geçmiş gün; "pazardan" gün sayılmaz', () => {
    expect(parseTransactionText('pazartesi taksi 180', tr).date).toBe('2026-12-07');
    expect(parseTransactionText('geçen salı 50 tl', tr).date).toBe('2026-12-01');
    const r = parseTransactionText('pazardan sebze 85', tr);
    expect(r.date).toBeUndefined();
    expect(r.note).toBe('Pazardan sebze');
  });
  it('önceki gün ve "3 gün önce"', () => {
    expect(parseTransactionText('önceki gün 40', tr).date).toBe('2026-12-06');
    expect(parseTransactionText('3 gün önce 75 tl', tr)).toMatchObject({
      date: '2026-12-05',
      amount: 75,
    });
  });
  it('hesap: ad eşleşmesi ve tek kredi kartı', () => {
    const ctx: ParseContext = {
      ...tr,
      accounts: [
        { id: 'a1', name: 'Ziraat Maaş', type: 'bank', currency: 'TRY' },
        { id: 'c1', name: 'Bonus', type: 'credit_card', currency: 'TRY' },
      ],
    };
    expect(parseTransactionText('ziraat maaş hesabından 500', ctx)).toMatchObject({
      accountId: 'a1',
      amount: 500,
    });
    expect(parseTransactionText('kredi kartıyla 320 tl benzin', ctx)).toMatchObject({
      accountId: 'c1',
      note: 'Benzin',
    });
  });
  it('boş ve tutarsız metin', () => {
    expect(parseTransactionText('', tr)).toEqual({ note: '' });
    expect(parseTransactionText('sadece not', tr)).toEqual({ note: 'Sadece not' });
  });
});

describe('parseTransactionText (yeni para birimleri)', () => {
  it('sterlin ve £; "yeni" yen sayılmaz', () => {
    expect(parseTransactionText('£12.50 kahve', tr)).toMatchObject({ amount: 12.5, currency: 'GBP' });
    expect(parseTransactionText('40 sterlin kitap', tr)).toMatchObject({ amount: 40, currency: 'GBP' });
    const r = parseTransactionText('yeni ayakkabı 1.500 tl', tr);
    expect(r).toMatchObject({ amount: 1500, currency: 'TRY', note: 'Yeni ayakkabı' });
  });
});

describe('parseTransactionText (EN)', () => {
  it('spent $12.50 on coffee yesterday', () => {
    expect(parseTransactionText('spent $12.50 on coffee yesterday', en)).toEqual({
      amount: 12.5,
      currency: 'USD',
      kind: 'expense',
      date: '2026-12-07',
      note: 'Coffee',
    });
  });
  it('slash date is month/day in EN', () => {
    expect(parseTransactionText('12/3 groceries 1,250', en)).toMatchObject({
      date: '2026-12-03',
      amount: 1250,
    });
  });
  it('salary on march 1st 2026', () => {
    expect(parseTransactionText('salary 3000 eur march 1st 2026', en)).toMatchObject({
      amount: 3000,
      currency: 'EUR',
      kind: 'income',
      date: '2026-03-01',
    });
  });
});

const cat = (id: string, name: string, kind: 'income' | 'expense' = 'expense'): Category => ({
  id,
  userId: 'u',
  name,
  icon: 'tag',
  color: '#000',
  kind,
  isDefault: name.startsWith('dashboard.'),
  sortOrder: 0,
  createdAt: '',
  updatedAt: '',
});

describe('parseTransactionText (yazıyla sayı, sesli giriş)', () => {
  it.each([
    ['öğle yemeği yüz elli lira', 150, 'Öğle yemeği'],
    ['benzin iki bin lira', 2000, 'Benzin'],
    ['kira on beş bin', 15000, 'Kira'],
    ['üç yüz yirmi beş lira market', 325, 'Market'],
    ['beş lira bahşiş', 5, 'Bahşiş'],
    ['iki simit otuz lira', 30, 'İki simit'],
  ])('%s', (text, amount, note) => {
    expect(parseTransactionText(text, tr)).toMatchObject({ amount, note });
  });

  it('tek başına küçük sayı ve miktar sözcükleri tutar sayılmaz', () => {
    expect(parseTransactionText('bir kahve 60 lira', tr)).toMatchObject({ amount: 60, note: 'Bir kahve' });
    expect(parseTransactionText('iki kilo elma elli lira', tr)).toMatchObject({ amount: 50 });
    expect(parseTransactionText('on dakika önce taksi 90', tr).amount).toBe(90);
  });

  it('"on gün önce" tarih olarak okunur', () => {
    expect(parseTransactionText('on gün önce market iki yüz', tr)).toMatchObject({
      amount: 200,
      date: '2026-11-28',
    });
  });
});

describe('suggestCategory', () => {
  const categories = [
    cat('g', 'dashboard.categories.groceries'),
    cat('f', 'dashboard.categories.food'),
    cat('t', 'dashboard.categories.transport'),
    cat('o', 'dashboard.categories.other'),
    cat('s', 'dashboard.categories.salary', 'income'),
    cat('gym', 'Spor salonu'),
  ];
  const labels: Record<string, string> = {
    'dashboard.categories.groceries': 'Market',
    'dashboard.categories.food': 'Yeme-İçme',
    'dashboard.categories.transport': 'Ulaşım',
    'dashboard.categories.other': 'Diğer',
    'dashboard.categories.salary': 'Maaş',
  };
  const labelOf = (c: Category) => labels[c.name] ?? c.name;
  const empty = buildCategoryModel([]);

  it('sözlük: ekli Türkçe biçimler', () => {
    expect(
      suggestCategory(empty, 'Bimden alışveriş', 'expense', categories, labelOf)?.categoryId
    ).toBe('g');
    expect(suggestCategory(empty, 'Taksiye', 'expense', categories, labelOf)?.categoryId).toBe('t');
    expect(suggestCategory(empty, 'sokak lezzeti', 'expense', categories, labelOf)).toBeNull();
  });
  it('kategori adı metinde (özel kategori)', () => {
    expect(
      suggestCategory(empty, 'spor salonu üyeliği', 'expense', categories, labelOf)?.categoryId
    ).toBe('gym');
  });
  it('yön dışı kategoriler ve "Diğer" önerilmez', () => {
    expect(suggestCategory(empty, 'maaş', 'expense', categories, labelOf)).toBeNull();
    expect(suggestCategory(empty, 'maaş', 'income', categories, labelOf)?.categoryId).toBe('s');
  });
  it('geçmiş sözlüğü geçersiz kılar (kullanıcı düzeltmesinden öğrenme)', () => {
    // Kullanıcı "Getir" siparişlerini hep Yeme-İçme'ye koyuyor (sözlük Market der).
    const model = buildCategoryModel([
      { categoryId: 'f', kind: 'expense', note: 'Getir yemek' },
      { categoryId: 'f', kind: 'expense', note: 'getir' },
      { categoryId: 'f', kind: 'expense', note: 'Getir siparişi' },
    ]);
    expect(suggestCategory(model, 'getir', 'expense', categories, labelOf)?.categoryId).toBe('f');
  });
  it('tek seferlik geçmiş tek başına zayıf; boş metin → öneri yok', () => {
    const model = buildCategoryModel([{ categoryId: 't', kind: 'expense', note: 'Ahmet' }]);
    expect(suggestCategory(model, 'ahmet', 'expense', categories, labelOf)?.categoryId).toBe('t');
    expect(suggestCategory(model, '   ', 'expense', categories, labelOf)).toBeNull();
    expect(suggestCategory(model, '250', 'expense', categories, labelOf)).toBeNull();
  });
});

describe('karmaşık konuşma cümleleri (sesle giriş)', () => {
  it.each([
    // [cümle, bağlam, beklenen alanlar]
    [
      '250 lira abonelik kategorisi netflix aboneliği 5 gün önce',
      tr,
      { amount: 250, currency: 'TRY', date: '2026-12-03', subscription: true, serviceName: 'Netflix', note: 'Netflix aboneliği' },
    ],
    [
      'iki yüz elli lira abonelik kategorisi Netflix aboneliği beş gün önce',
      tr,
      { amount: 250, date: '2026-12-03', subscription: true, serviceName: 'Netflix' },
    ],
    [
      'dün akşam migrostan 340 lira 50 kuruş market alışverişi yaptım',
      tr,
      { amount: 340.5, currency: 'TRY', date: '2026-12-07', note: 'Migrostan market alışverişi' },
    ],
    ['geçen hafta 1.200 TL kira ödedim', tr, { amount: 1200, date: '2026-12-01', kind: 'expense', note: 'Kira' }],
    ['iki hafta önce spotify 60 lira', tr, { amount: 60, date: '2026-11-24', note: 'Spotify' }],
    ['bir ay önce maaşım yattı 45 bin lira', tr, { amount: 45000, date: '2026-11-08', kind: 'income' }],
    ['geçen ay elektrik faturası 620 TL', tr, { amount: 620, date: '2026-11-08', note: 'Elektrik faturası' }],
    ['üç gün önce 1.250,75 TL benzin aldım', tr, { amount: 1250.75, date: '2026-12-05', note: 'Benzin' }],
    ['bu sabah simit 15 lira', tr, { amount: 15, date: TODAY, note: 'Simit' }],
    ['yesterday 12 dollars and 50 cents coffee', en, { amount: 12.5, currency: 'USD', date: '2026-12-07', note: 'Coffee' }],
    [
      'spent 40 dollars on spotify subscription 2 weeks ago',
      en,
      { amount: 40, currency: 'USD', date: '2026-11-24', subscription: true, serviceName: 'Spotify' },
    ],
    ['a month ago rent 900 euro', en, { amount: 900, currency: 'EUR', date: '2026-11-08', note: 'Rent' }],
  ] as const)('%s', (text, ctx, expected) => {
    expect(parseTransactionText(text, ctx)).toMatchObject(expected);
  });

  it('31 Mart − 1 ay → Şubat sonu', () => {
    expect(parseTransactionText('bir ay önce 100 tl', { locale: 'tr', today: '2026-03-31' }).date).toBe(
      '2026-02-28'
    );
  });

  it('miktar bildiren sayılar tutar ya da tarih olmaz', () => {
    expect(parseTransactionText('iki kilo elma 80 lira', tr)).toMatchObject({ amount: 80 });
    expect(parseTransactionText('on dakika önce taksi 150 lira', tr)).toMatchObject({ amount: 150 });
  });
});

describe('para birimleri, küsurat ve yazıyla sayılar (TR/EN)', () => {
  it.each([
    ['50 euro otel', tr, { amount: 50, currency: 'EUR', note: 'Otel' }],
    ['yirmi beş dolar kahve', tr, { amount: 25, currency: 'USD', note: 'Kahve' }],
    ['londrada 12 pound 40 pence kahve', tr, { amount: 12.4, currency: 'GBP' }],
    ['3 euro 50 cent su', tr, { amount: 3.5, currency: 'EUR', note: 'Su' }],
    ['amazon 19 dolar 99 sent', tr, { amount: 19.99, currency: 'USD', note: 'Amazon' }],
    ['otuz lira yetmiş beş kuruş ekmek', tr, { amount: 30.75, currency: 'TRY', note: 'Ekmek' }],
    ['50 kuruş poşet', tr, { amount: 0.5, currency: 'TRY', note: 'Poşet' }],
    ['yüz elli avro uçak bileti', tr, { amount: 150, currency: 'EUR' }],
    ['200 kanada doları otel', tr, { amount: 200, currency: 'CAD', note: 'Otel' }],
    ['500 norveç kronu', tr, { amount: 500, currency: 'NOK' }],
    ['1500 yen ramen', tr, { amount: 1500, currency: 'JPY' }],
    ['on buçuk lira', tr, { amount: 10.5, currency: 'TRY' }],
    ['iki buçuk milyon lira ev', tr, { amount: 2500000, note: 'Ev' }],
    ['5 bin 500 lira', tr, { amount: 5500 }],
    ['evvelki gün 45 lira otopark', tr, { amount: 45, date: '2026-12-06', note: 'Otopark' }],
    ['on dakika önce taksi 150 lira', tr, { amount: 150, date: TODAY, note: 'Taksi' }],
    ['hesabıma 3000 lira yattı', tr, { amount: 3000, kind: 'income' }],
    ['iki simit 30 lira', tr, { amount: 30, note: 'İki simit' }],
    ['twenty dollars taxi', en, { amount: 20, currency: 'USD', note: 'Taxi' }],
    ['one hundred twenty dollars shoes', en, { amount: 120, currency: 'USD', note: 'Shoes' }],
    ['twenty-five dollars lunch', en, { amount: 25, currency: 'USD' }],
    ['i paid a hundred dollars for shoes', en, { amount: 100, kind: 'expense', note: 'Shoes' }],
    ['spent twelve fifty on lunch', en, { amount: 12.5, kind: 'expense', note: 'Lunch' }],
    ['four ninety nine app', en, { amount: 4.99, note: 'App' }],
    ['3 bucks coffee', en, { amount: 3, currency: 'USD', note: 'Coffee' }],
    ['99 cents app', en, { amount: 0.99, note: 'App' }],
    ['15 pounds 30 pence groceries', en, { amount: 15.3, currency: 'GBP' }],
    ['50 canadian dollars dinner', en, { amount: 50, currency: 'CAD', note: 'Dinner' }],
    ['got paid 2,500 dollars salary', en, { amount: 2500, kind: 'income' }],
    ['refund 20 dollars', en, { amount: 20, kind: 'income' }],
    ['the day before yesterday 30 euros', en, { amount: 30, currency: 'EUR', date: '2026-12-06' }],
    ['ten minutes ago taxi 15 dollars', en, { amount: 15, date: TODAY, note: 'Taxi' }],
    ['two tickets 40 dollars', en, { amount: 40, note: 'Two tickets' }],
    ['netflix subscription 15.99 a month', en, { amount: 15.99, subscription: true, serviceName: 'Netflix' }],
    ['I won 500 dollars', en, { amount: 500, currency: 'USD' }],
  ] as const)('%s', (text, ctx, expected) => {
    expect(parseTransactionText(text, ctx)).toMatchObject(expected);
  });

  it('İngilizce sözcük olan para adları tek başına para birimi sayılmaz', () => {
    expect(parseTransactionText('real estate fee 300', en).currency).toBeUndefined();
  });
});

describe('kategori sözlüğü (genişletilmiş)', () => {
  const cats = ['groceries', 'food', 'transport', 'rent', 'subscriptions', 'other']
    .map((n) => cat(n, `dashboard.categories.${n}`))
    .concat(['salary', 'freelance'].map((n) => cat(n, `dashboard.categories.${n}`, 'income')));
  const labelOf = (c: Category) => c.name;
  const m = buildCategoryModel([]);
  it.each([
    ['Simit', 'food'],
    ['Sabah simit çay', 'food'],
    ['Coffee', 'food'],
    ['Burger King', 'food'],
    ['Uçak bileti', 'transport'],
    ['Taxi', 'transport'],
    ['Migrostan market alışverişi', 'groceries'],
    ['Süt', 'groceries'],
    ['Rent', 'rent'],
    ['Apple Music', 'subscriptions'],
    ['Salary', 'salary'],
  ] as const)('%s → %s', (text, id) => {
    const kind = id === 'salary' ? 'income' : 'expense';
    expect(suggestCategory(m, text, kind, cats, labelOf)?.categoryId).toBe(id);
  });
  it('eşleşme yoksa öneri yok (kullanıcı seçer)', () => {
    expect(suggestCategory(m, 'Doktor', 'expense', cats, labelOf)).toBeNull();
  });
});
