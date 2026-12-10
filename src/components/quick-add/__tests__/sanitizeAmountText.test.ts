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
