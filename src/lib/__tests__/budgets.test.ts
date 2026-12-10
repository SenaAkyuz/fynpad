
describe('bütçe temposu', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { projectMonthEnd, paceWarning } = require('@/lib/budgets') as typeof import('@/lib/budgets');
  const budget = { amount: 1000 } as import('@/types').CategoryBudget;

  it('ay sonu tahmini: harcama / geçen gün × ayın gün sayısı', () => {
    // 10 Aralık, 31 gün: 400 / 10 × 31 = 1240
    expect(projectMonthEnd(400, new Date(2026, 11, 10))).toBeCloseTo(1240);
  });

  it('ayın ilk 3 gününde ve harcama yokken tahmin yok', () => {
    expect(projectMonthEnd(400, new Date(2026, 11, 3))).toBeNull();
    expect(projectMonthEnd(0, new Date(2026, 11, 20))).toBeNull();
  });

  it('uyarı yalnız limit henüz aşılmamış ama tempo aşacaksa', () => {
    const asOf = new Date(2026, 11, 10);
    expect(paceWarning({ budget, spent: 400, isOver: false }, asOf)).toBeCloseTo(1240);
    expect(paceWarning({ budget, spent: 200, isOver: false }, asOf)).toBeNull(); // 620 ≤ 1000
    expect(paceWarning({ budget, spent: 1200, isOver: true }, asOf)).toBeNull();
  });
});
