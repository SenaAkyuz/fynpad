import { EXTERNAL_MAX_AWAY_MS, isExternalActivityActive, withExternalActivity } from '@/lib/externalActivity';

describe('withExternalActivity', () => {
  it('çağrı sürerken etkin, bitince (hata olsa da) kapanır', async () => {
    expect(isExternalActivityActive()).toBe(false);
    let during = false;
    await withExternalActivity(async () => {
      during = isExternalActivityActive();
    });
    expect(during).toBe(true);
    expect(isExternalActivityActive()).toBe(false);
    await expect(
      withExternalActivity(async () => {
        throw new Error('x');
      })
    ).rejects.toThrow('x');
    expect(isExternalActivityActive()).toBe(false);
  });

  it('çok uzun süren işaret takılı sayılır (dönüşte kilit istenir)', async () => {
    let stale = true;
    await withExternalActivity(async () => {
      stale = isExternalActivityActive(Date.now() + EXTERNAL_MAX_AWAY_MS + 1);
    });
    expect(stale).toBe(false);
  });
});
