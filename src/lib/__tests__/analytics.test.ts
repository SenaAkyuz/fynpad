
describe('netTrendPercent', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { netTrendPercent } = require('@/lib/analytics') as typeof import('@/lib/analytics');

  it('aynı işaretli netlerde yüzde değişim', () => {
    expect(netTrendPercent(150, 100)).toBeCloseTo(50);
    expect(netTrendPercent(-200, -100)).toBeCloseTo(-100);
    expect(netTrendPercent(0, 400)).toBeCloseTo(-100);
  });

  it('işaret değişiminde ve önceki net 0 iken yüzde yok (−%112 gibi yanıltıcı değer çıkmaz)', () => {
    expect(netTrendPercent(-512.5, 4000)).toBeNull();
    expect(netTrendPercent(300, -100)).toBeNull();
    expect(netTrendPercent(100, 0)).toBeNull();
  });
});
