import { __resetTimezoneSyncForTests, processRecurringRules, syncTimezone } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';

/**
 * 0016: sunucu tekrarlayan işlem sınırını kullanıcının yerel bugününe göre çizer. İstemci
 * cihazın IANA saat dilimini set_my_timezone ile bildirir (oturumda bir kez), sonra işler.
 */

const rpcMock = jest.spyOn(supabase, 'rpc');
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

beforeEach(() => {
  __resetTimezoneSyncForTests();
  rpcMock.mockImplementation(((fn: string) =>
    Promise.resolve({ data: fn === 'process_my_recurring_rules' ? 2 : null, error: null })) as never);
});

afterEach(() => {
  jest.clearAllMocks();
});

it('işlemeden önce saat dilimini bir kez bildirir', async () => {
  await expect(processRecurringRules('2026-12-07')).resolves.toBe(2);
  await processRecurringRules('2026-12-07');
  const calls = rpcMock.mock.calls.map((c) => c[0]);
  expect(calls).toEqual(['set_my_timezone', 'process_my_recurring_rules', 'process_my_recurring_rules']);
  expect(rpcMock).toHaveBeenCalledWith('set_my_timezone', { p_timezone: tz });
});

it('saat dilimi bildirilemezse (migration yok / ağ) işleme yine devam eder ve sonra tekrar dener', async () => {
  rpcMock.mockImplementation(((fn: string) =>
    fn === 'set_my_timezone'
      ? Promise.resolve({ data: null, error: { message: 'function does not exist' } })
      : Promise.resolve({ data: 0, error: null })) as never);
  await expect(processRecurringRules()).resolves.toBe(0);
  await syncTimezone();
  expect(rpcMock.mock.calls.filter((c) => c[0] === 'set_my_timezone')).toHaveLength(2);
});
