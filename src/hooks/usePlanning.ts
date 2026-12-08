import { useMemo } from 'react';

import { useAccountBalances } from '@/hooks/useAccounts';
import { useBudgets } from '@/hooks/useBudgets';
import { useProfile } from '@/hooks/useProfile';
import { useRecurringRules } from '@/hooks/useRecurringRules';
import { toISODate } from '@/lib/format';
import { computeSafeToSpend, plannedItemsBetween } from '@/lib/planning';
import { useAppStore } from '@/stores/useAppStore';
import type { Currency } from '@/types';

/** Ana sayfa ile aynı raporlama para birimi (kullanıcı seçimi → profil → TRY). */
export function useReportingCurrency(): Currency {
  const { data: profile } = useProfile();
  const reporting = useAppStore((s) => s.reportingCurrency);
  return reporting ?? profile?.defaultCurrency ?? 'TRY';
}

/** Planlama verisi: kurallar, bütçeler, hesaplar ve kart borçları tek yerde. */
export function usePlanningData() {
  const { accounts, transactions, transfers, balances, isLoading } = useAccountBalances();
  const { data: budgets = [], isLoading: budgetsLoading } = useBudgets();
  const { data: rules = [], isLoading: rulesLoading } = useRecurringRules();

  // Kart borcu = negatif bakiyenin mutlak değeri (kuruş).
  const cardDebtCents = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of accounts) {
      if (a.type === 'credit_card')
        map.set(a.id, Math.max(0, -(balances.get(a.id)?.balanceCents ?? 0)));
    }
    return map;
  }, [accounts, balances]);

  return {
    accounts,
    transactions,
    transfers,
    budgets,
    rules,
    cardDebtCents,
    isLoading: isLoading || budgetsLoading || rulesLoading,
  };
}

/** Bir para birimi için günlük harcanabilir tutar (yoksa null). */
export function useSafeToSpend(currency: Currency) {
  const { budgets, transactions, rules, isLoading } = usePlanningData();
  const today = toISODate(new Date());
  const value = useMemo(
    () => computeSafeToSpend({ currency, budgets, transactions, rules }),
    // `today` gün değişince yeniden hesaplasın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currency, budgets, transactions, rules, today]
  );
  return { value, isLoading };
}

/** Bugünden (hariç) itibaren `days` gün içindeki planlı ödemeler/gelirler. */
export function useUpcoming(days: number) {
  const { rules, accounts, cardDebtCents } = usePlanningData();
  const now = new Date();
  const fromISO = toISODate(now);
  const toISO = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  return useMemo(
    () => plannedItemsBetween({ rules, accounts, cardDebtCents, fromISO, toISO }),
    [rules, accounts, cardDebtCents, fromISO, toISO]
  );
}
