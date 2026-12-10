
describe('projectGoalDate', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { projectGoalDate } = require('@/lib/goals') as typeof import('@/lib/goals');
  const today = new Date(2026, 11, 10);

  it('son 90 günün net katkı hızıyla ulaşma tarihi', () => {
    // 90 günde 900 → günde 10; kalan 300 → 30 gün sonra: 9 Ocak 2027
    expect(
      projectGoalDate({
        remaining: 300,
        createdAt: '2026-01-01T00:00:00Z',
        contributions: [
          { amount: 1000, kind: 'manual' },
          { amount: -100, kind: 'manual' },
          { amount: 5000, kind: 'initial' },
        ],
        today,
      })
    ).toBe('2027-01-09');
  });

  it('yeni hedef, katkısız ya da eksi hız → tahmin yok', () => {
    const base = { remaining: 300, today };
    expect(projectGoalDate({ ...base, createdAt: '2026-12-01T00:00:00Z', contributions: [{ amount: 100, kind: 'manual' }] })).toBeNull();
    expect(projectGoalDate({ ...base, createdAt: '2026-01-01T00:00:00Z', contributions: [] })).toBeNull();
    expect(projectGoalDate({ ...base, createdAt: '2026-01-01T00:00:00Z', contributions: [{ amount: -50, kind: 'manual' }] })).toBeNull();
  });
});
