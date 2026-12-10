import { addToGoal, contributeToGoal, listGoalContributions, subtractFromGoal } from '@/lib/goals';
import { supabase } from '@/lib/supabase';

/**
 * 0018 istemci sınırı: katkı tabloya yazılır (tutarı sunucu günceller); çevrimdışı tekrar
 * (23505) tek katkıdır; 0018 henüz yoksa eski yola (current_amount güncelleme) düşer.
 */

type Call = { table: string; op: string; args: unknown[] };
let calls: Call[];
let insertError: { code: string } | null;
let selectError: { code: string } | null;
let goalAmount: number;

const goalRow = () => ({
  id: 'g1',
  user_id: 'u1',
  name: 'Tatil',
  description: null,
  target_amount: '1000',
  current_amount: String(goalAmount),
  currency: 'TRY',
  target_date: null,
  icon_key: null,
  completed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
});

function builder(table: string) {
  const chain: Record<string, unknown> = {};
  const record =
    (op: string) =>
    (...args: unknown[]) => {
      calls.push({ table, op, args });
      if (table === 'goals' && op === 'update') {
        goalAmount = Number((args[0] as { current_amount: number }).current_amount);
      }
      return chain;
    };
  for (const op of ['select', 'eq', 'order', 'update']) chain[op] = record(op);
  chain.insert = (...args: unknown[]) => {
    calls.push({ table, op: 'insert', args });
    return Promise.resolve({ data: null, error: insertError });
  };
  chain.single = () => Promise.resolve({ data: goalRow(), error: null });
  chain.then = (resolve: (v: unknown) => void) =>
    resolve(
      table === 'goal_contributions'
        ? {
            data: selectError
              ? null
              : [
                  {
                    id: 'c1',
                    goal_id: 'g1',
                    user_id: 'u1',
                    amount: '-12.50',
                    kind: 'manual',
                    note: null,
                    contributed_on: '2026-12-08',
                    created_at: '2026-12-08T10:00:00Z',
                  },
                ],
            error: selectError,
          }
        : { data: null, error: null }
    );
  return chain;
}

beforeEach(() => {
  calls = [];
  insertError = null;
  selectError = null;
  goalAmount = 100;
  jest
    .spyOn(supabase.auth, 'getUser')
    .mockResolvedValue({ data: { user: { id: 'u1' } }, error: null } as never);
  jest.spyOn(supabase, 'from').mockImplementation(((table: string) => builder(table)) as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('katkıyı istemci kimliğiyle tabloya yazar, hedefi doğrudan güncellemez', async () => {
  await addToGoal('g1', 25.5, 'c-1');
  const insert = calls.find((c) => c.op === 'insert');
  expect(insert?.table).toBe('goal_contributions');
  expect(insert?.args[0]).toMatchObject({ id: 'c-1', goal_id: 'g1', user_id: 'u1', amount: 25.5 });
  expect(calls.some((c) => c.table === 'goals' && c.op === 'update')).toBe(false);
});

it('çekme eksi katkıdır', async () => {
  await subtractFromGoal('g1', 10, 'c-2');
  expect(calls.find((c) => c.op === 'insert')?.args[0]).toMatchObject({ amount: -10 });
});

it('tekrar gönderim (23505) hata değildir', async () => {
  insertError = { code: '23505' };
  await expect(contributeToGoal({ id: 'c-1', goalId: 'g1', amount: 5 })).resolves.toMatchObject({
    id: 'g1',
  });
});

it('0018 yoksa eski yola düşer (current_amount güncelleme), tutar doğru', async () => {
  insertError = { code: 'PGRST205' };
  const goal = await addToGoal('g1', 0.1, 'c-3');
  expect(goal.currentAmount).toBeCloseTo(100.1, 10);
  expect(calls.some((c) => c.table === 'goals' && c.op === 'update')).toBe(true);
});

it('kuyruktaki eski mutasyon (contributionId yok) eski yolu kullanır', async () => {
  await subtractFromGoal('g1', 150);
  expect(goalAmount).toBe(0);
  expect(calls.some((c) => c.op === 'insert')).toBe(false);
});

it('başka hata fırlatılır', async () => {
  insertError = { code: '23503' };
  await expect(contributeToGoal({ id: 'c-4', goalId: 'g1', amount: 5 })).rejects.toMatchObject({
    code: '23503',
  });
});

it('geçmiş listesi işaretli sayıya çevrilir; tablo yoksa boş', async () => {
  const list = await listGoalContributions('g1');
  expect(list[0]).toMatchObject({ amount: -12.5, kind: 'manual', contributedOn: '2026-12-08' });
  selectError = { code: '42P01' };
  await expect(listGoalContributions('g1')).resolves.toEqual([]);
});
