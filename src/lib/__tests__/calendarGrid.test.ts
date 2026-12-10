import { isDayEnabled, monthCells, monthKeyOf, weekdayLabels } from '@/lib/calendarGrid';

describe('calendarGrid', () => {
  it('TR haftası pazartesi başlar: Aralık 2026 (1 Aralık salı) → 1 boşluk', () => {
    const cells = monthCells(new Date(2026, 11, 15), 'tr');
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe('2026-12-01');
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });

  it('EN haftası pazar başlar: Aralık 2026 → 2 boşluk', () => {
    const cells = monthCells(new Date(2026, 11, 1), 'en');
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01']);
  });

  it('şubat artık yıl', () => {
    expect(monthCells(new Date(2028, 1, 1), 'tr').filter(Boolean)).toHaveLength(29);
  });

  it('gün başlıkları 7 tane', () => {
    expect(weekdayLabels('tr')).toHaveLength(7);
    expect(weekdayLabels('en')).toHaveLength(7);
  });

  it('min/max sınırı dahil', () => {
    expect(isDayEnabled('2026-12-10', '2026-12-10')).toBe(true);
    expect(isDayEnabled('2026-12-09', '2026-12-10')).toBe(false);
    expect(isDayEnabled('2026-12-11', undefined, '2026-12-10')).toBe(false);
    expect(monthKeyOf(new Date(2026, 11, 31))).toBe('2026-12');
  });
});
