import { sanitizeAmountText } from '@/components/quick-add/AmountInput';

jest.mock('@/theme/useTheme', () => ({ useTheme: () => ({ colors: {}, resolved: 'light' }) }));

describe('sanitizeAmountText', () => {
  it('yalnız rakam ve tek ayraç bırakır (harf, boşluk, eksi atılır)', () => {
    expect(sanitizeAmountText('12a3', ',')).toBe('123');
    expect(sanitizeAmountText(' -45 ', '.')).toBe('45');
    expect(sanitizeAmountText('abc', ',')).toBe('');
  });

  it('ayracı dilin ayracına çevirir', () => {
    expect(sanitizeAmountText('12.5', ',')).toBe('12,5');
    expect(sanitizeAmountText('42,5', '.')).toBe('42.5');
  });

  it('ikinci ayracı yok sayar', () => {
    expect(sanitizeAmountText('1,2,3', ',')).toBe('1,23');
    expect(sanitizeAmountText('1.2,3', '.')).toBe('1.23');
  });

  it('baştaki sıfırları atar, "0," korunur', () => {
    expect(sanitizeAmountText('007', ',')).toBe('7');
    expect(sanitizeAmountText('0,5', ',')).toBe('0,5');
    expect(sanitizeAmountText(',5', ',')).toBe('0,5');
    expect(sanitizeAmountText('0', ',')).toBe('0');
  });

  it('tam kısmı 12 haneyle sınırlar', () => {
    expect(sanitizeAmountText('12345678901234', '.')).toBe('123456789012');
  });
});

describe('amountToText', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { amountToText } = require('@/components/quick-add/AmountInput') as typeof import('@/components/quick-add/AmountInput');

  it('küsuratlı tutarı para biriminin hanesiyle yazar', () => {
    expect(amountToText(12.5, ',', 2)).toBe('12,50');
    expect(amountToText(37.5, '.', 2)).toBe('37.50');
    expect(amountToText(0.05, ',', 2)).toBe('0,05');
  });

  it('tam tutar ve küsuratsız para birimi küsuratsız kalır', () => {
    expect(amountToText(12, ',', 2)).toBe('12');
    expect(amountToText(1500, '.', 0)).toBe('1500');
  });

  it('boş/geçersiz değer boş metin', () => {
    expect(amountToText(0, ',', 2)).toBe('');
    expect(amountToText(Number.NaN, ',', 2)).toBe('');
  });
});
