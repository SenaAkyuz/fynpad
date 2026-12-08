import { useMemo } from 'react';

import { useAccountBalances } from '@/hooks/useAccounts';
import { useBudgets } from '@/hooks/useBudgets';
import { useInstallmentPlans } from '@/hooks/useInstallments';
import { useProfile } from '@/hooks/useProfile';
import { useRecurringRules } from '@/hooks/useRecurringRules';
import { cardDueAmountCents, cardStatement, type CardStatement } from '@/lib/creditCards';
import { toISODate } from '@/lib/format';
import { computeSafeToSpend, plannedItemsBetween } from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import type { Account } from '@/types/account';
import type { Currency } from '@/types';

/** Ana sayfa ile aynı raporlama para birimi (kullanıcı seçimi → profil → TRY). */
export function useReportingCurrency(): Currency {
  const { data: profile } = useProfile();
  const reporting = useAppStore((s) => s.reportingCurrency);
  return reporting ?? profile?.defaultCurrency ?? 'TRY';
}

/**
 * Planlama verisi tek yerde: kurallar, bütçeler, hesaplar, kart borç/ekstreleri, taksitler,
 * borç/alacak. `plannedSources` plannedItemsBetween'e olduğu gibi verilir.
 */
export function usePlanningData() {
  const {
    accounts,
    transactions,
    transfers,
    balances,
    flows,
    debts,
    debtPayments,
    isLoading,
  } = useAccountBalances();
  const { data: budgets = [], isLoading: budgetsLoading } = useBudgets();
  const { data: rules = [], isLoading: rulesLoading } = useRecurringRules();
  const { data: plans = [] } = useInstallmentPlans();
  const today = toISODate(new Date());

  // Kart borcu = negatif bakiyenin mutlak değeri (kuruş).
  const cardDebtCents = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of accounts) {
      if (a.type === 'credit_card')
        map.set(a.id, Math.max(0, -(balances.get(a.id)?.balanceCents ?? 0)));
    }
    return map;
  }, [accounts, balances]);

  const statements = useMemo(() => {
    const map = new Map<string, CardStatement>();
    for (const a of accounts) {
      const st = cardStatement(a, flows.get(a.id) ?? [], today);
      if (st) map.set(a.id, st);
    }
    return map;
  }, [accounts, flows, today]);

  const plannedSources = useMemo(
    () => ({
      rules,
      accounts,
      cardDebtCents,
      cardDueAmount: (account: Account, dueISO: string) =>
        cardDueAmountCents(
          statements.get(account.id) ?? null,
          cardDebtCents.get(account.id) ?? 0,
          dueISO
        ),
      plans,
      debts,
      payments: debtPayments,
    }),
    [rules, accounts, cardDebtCents, statements, plans, debts, debtPayments]
  );

  return {
    accounts,
    transactions,
    transfers,
    balances,
    flows,
    budgets,
    rules,
    plans,
    debts,
    debtPayments,
    cardDebtCents,
    statements,
    plannedSources,
    isLoading: isLoading || budgetsLoading || rulesLoading,
  };
}

/** Bir para birimi için günlük harcanabilir tutar (yoksa null). */
export function useSafeToSpend(currency: Currency) {
  const { budgets, transactions, rules, plans, isLoading } = usePlanningData();
  const today = toISODate(new Date());
  const value = useMemo(
    () => computeSafeToSpend({ currency, budgets, transactions, rules, plans }),
    // `today` gün değişince yeniden hesaplasın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currency, budgets, transactions, rules, plans, today]
  );
  return { value, isLoading };
}

/** Bugünden (hariç) itibaren `days` gün içindeki planlı ödemeler/gelirler. */
export function useUpcoming(days: number) {
  const { plannedSources } = usePlanningData();
  const now = new Date();
  const fromISO = toISODate(now);
  const toISO = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  return useMemo(
    () => plannedItemsBetween({ ...plannedSources, fromISO, toISO }),
    [plannedSources, fromISO, toISO]
  );
}
