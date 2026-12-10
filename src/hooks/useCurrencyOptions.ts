import { useMemo } from 'react';

import { useAccounts } from '@/hooks/useAccounts';
import { useBudgets } from '@/hooks/useBudgets';
import { useDebts } from '@/hooks/useDebts';
import { useSubscriptions } from '@/hooks/useSubscriptions';
import { useTransactions } from '@/hooks/useTransactions';
import { distinctCurrencies } from '@/lib/currencyScope';
import type { Currency } from '@/types';

/**
 * Para birimi seçicilerinin TEK veri kaynağı. Seçenekler döneme bağlı değildir; kullanıcının
 * gerçekten kullandığı para birimlerinden gelir: açık hesaplar, tüm işlemler (hesapsız olanlar
 * dahil), abonelikler, bütçeler ve borç/alacak kayıtları. Ekran kendine özgü kayıtları `extra`
 * ile ekleyebilir. Sıra her yerde aynı (TRY, USD, EUR, ardından diğerleri).
 * Tüm sorgular zaten önbellekte tutulan ortak listelerdir; ek istek açmaz.
 */
export function useCurrencyOptions(extra: readonly { currency: Currency }[] = []): Currency[] {
  const { data: accounts } = useAccounts();
  const { data: transactions } = useTransactions();
  const { data: subscriptions } = useSubscriptions();
  const { data: budgets } = useBudgets();
  const { data: debts } = useDebts();
  return useMemo(
    () =>
      distinctCurrencies([
        ...(accounts ?? []).filter((a) => !a.archivedAt),
        ...(transactions ?? []),
        ...(subscriptions ?? []),
        ...(budgets ?? []),
        ...(debts ?? []),
        ...extra,
      ]),
    [accounts, transactions, subscriptions, budgets, debts, extra]
  );
}
