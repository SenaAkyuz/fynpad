import { createRecurringRule, updateRecurringRule } from '@/lib/recurring';
import { supabase } from '@/lib/supabase';

/**
 * 0017: tekrarlayan kural hesabı. RPC imzası eski sürümle aynı kalır; hesap seçildiyse kurala
 * sonradan yazılır ve RPC'nin ürettiği işlemler aynı hesaba taşınır (yalnızca ilk atamada).
 */

type Call = { table: string; op: string; args: unknown[] };

const baseRow = {
  id: 'rule-1',
  user_id: 'u1',
  category_id: 'c1',
  amount: '150.25',
  currency: 'EUR',
  kind: 'expense',
  note: null,
  frequency: 'monthly',
  day_of_week: null,
  day_of_month: 5,
  month_of_year: null,
  start_date: '2026-12-01',
  end_date: null,
  last_generated_date: null,
  active: true,
  is_subscription: false,
  service_name: null,
  plan_name: null,
  icon_key: null,
  account_id: null as string | null,
  created_at: '2026-12-08T00:00:00Z',
  updated_at: '2026-12-08T00:00:00Z',
};

let calls: Call[];
let ruleUpdateResult: unknown;

function builder(table: string) {
  const chain: Record<string, unknown> = {};
  for (const op of ['update', 'eq', 'is', 'select']) {
    chain[op] = (...args: unknown[]) => {
      calls.push({ table, op, args });
      return chain;
    };
  }
  const result =
    table === 'recurring_rules'
      ? { data: ruleUpdateResult, error: null }
      : { data: null, error: null };
  chain.maybeSingle = () => Promise.resolve(result);
  chain.single = () => Promise.resolve(result);
  chain.then = (resolve: (v: unknown) => void) => resolve(result);
  return chain;
}

const input = {
  categoryId: 'c1',
  amount: 150.25,
  currency: 'EUR' as const,
  kind: 'expense' as const,
  frequency: 'monthly' as const,
  dayOfMonth: 5,
  startDate: '2026-12-01',
  clientRequestId: 'req-1',
  initialTransactionDate: null,
};

beforeEach(() => {
  calls = [];
  ruleUpdateResult = { ...baseRow, account_id: 'acc-eur' };
  jest.spyOn(supabase, 'rpc').mockImplementation(((fn: string) =>
    Promise.resolve({
      data: fn === 'create_recurring_rule_with_initial_transaction' ? baseRow : 0,
      error: null,
    })) as never);
  jest.spyOn(supabase, 'from').mockImplementation(((table: string) => builder(table)) as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('hesap seçilmezse RPC dışında yazım yapmaz (eski davranış)', async () => {
  const rule = await createRecurringRule(input);
  expect(rule.accountId).toBeNull();
  expect(rule.amount).toBe(150.25);
  expect(calls).toHaveLength(0);
});

it('RPC parametreleri eski imzayla aynı kalır (hesap parametresi gönderilmez)', async () => {
  await createRecurringRule({ ...input, accountId: 'acc-eur' });
  const args = (supabase.rpc as jest.Mock).mock.calls[0][1] as Record<string, unknown>;
  expect(Object.keys(args)).not.toContain('p_account_id');
});

it('hesap seçildiyse kurala yazar ve kuralın aynı para birimli işlemlerini taşır', async () => {
  const rule = await createRecurringRule({ ...input, accountId: 'acc-eur' });
  expect(rule.accountId).toBe('acc-eur');

  const ruleOps = calls.filter((c) => c.table === 'recurring_rules');
  expect(ruleOps).toContainEqual({
    table: 'recurring_rules',
    op: 'update',
    args: [{ account_id: 'acc-eur' }],
  });
  // Yalnızca hesabı henüz boş olan kural güncellenir (çevrimdışı tekrar güvenliği).
  expect(ruleOps).toContainEqual({
    table: 'recurring_rules',
    op: 'is',
    args: ['account_id', null],
  });

  const txOps = calls.filter((c) => c.table === 'transactions');
  expect(txOps).toEqual([
    { table: 'transactions', op: 'update', args: [{ account_id: 'acc-eur' }] },
    { table: 'transactions', op: 'eq', args: ['recurring_rule_id', 'rule-1'] },
    { table: 'transactions', op: 'eq', args: ['currency', 'EUR'] },
  ]);
});

it('kuralın hesabı zaten atanmışsa (tekrar gönderim) işlemlere dokunmaz', async () => {
  ruleUpdateResult = null;
  await createRecurringRule({ ...input, accountId: 'acc-eur' });
  expect(calls.filter((c) => c.table === 'transactions')).toHaveLength(0);
});

it('düzenlemede accountId yalnızca verildiyse gönderilir', async () => {
  ruleUpdateResult = baseRow;
  await updateRecurringRule('rule-1', { amount: 10 });
  expect(calls.find((c) => c.op === 'update')?.args[0]).toEqual({ amount: 10 });

  calls = [];
  await updateRecurringRule('rule-1', { accountId: null });
  expect(calls.find((c) => c.op === 'update')?.args[0]).toEqual({ account_id: null });
});
