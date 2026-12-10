import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useCurrencyOptions } from '@/hooks/useCurrencyOptions';
import { useFxRates } from '@/hooks/useFxRates';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { distinctCurrencies, dominantCurrency, resolveView } from '@/lib/currencyScope';
import { useEntitlement } from '@/lib/entitlements';
import { convert } from '@/lib/fx';
import { convertTransactions, fetchEcbSeries, seriesRange } from '@/lib/fxHistory';
import { computeBudgetStatus } from '@/lib/budgets';
import { fromISODate, toISODate } from '@/lib/format';
import { useAppStore, type ViewCurrency } from '@/stores/useAppStore';
import type { BudgetStatus, CategoryBudget, Currency, Transaction } from '@/types';

export { dominantCurrency, resolveView };

const HOUR = 3_600_000;

/** Tarihli ECB kurları; yalnızca gerektiğinde (Premium "Tümü") istenir, cihazda önbelleklenir. */
export function useFxSeries(from: string, to: string, currencies: Currency[], enabled: boolean) {
  const today = toISODate(new Date());
  const range = seriesRange(from, to, today);
  const quotes = [...currencies].sort();
  return useQuery({
    queryKey: ['fx', 'series', range.from, range.to, quotes.join(',')],
    queryFn: () => fetchEcbSeries(range.from, range.to, quotes),
    enabled: enabled && quotes.length > 0,
    staleTime: 6 * HOUR,
    gcTime: 7 * 24 * HOUR,
    retry: 1,
  });
}

export type CurrencyView = {
  /** Seçili görünüm: tek para birimi ya da "ALL". */
  view: ViewCurrency;
  /** Tümü + Premium: tutarlar ana para birimine kurla çevrilmiş tek toplam (≈, kuruşsuz). */
  combined: boolean;
  /** Tümü + ücretsiz: her para biriminin toplamı ayrı ayrı gösterilir (çeviri yok). */
  split: boolean;
  /** Tutarların gösterildiği para birimi ("ALL" → ana para birimi). */
  currency: Currency;
  /** Seçicide listelenecek para birimleri (kayıtlarda geçenler). */
  options: Currency[];
  premium: boolean;
  setView: (v: ViewCurrency) => void;
  /** Toplama girecek işlemler: "ALL"da işlem tarihindeki kurla çevrilmiş kopyalar. */
  scope: (txs: Transaction[]) => Transaction[];
  /**
   * Dönüşüm bilgisi (yalnızca "ALL"). `complete`: toplam doğru hesaplanabilir mi (tek para
   * birimi görünümünde hep true; "Tümü"nde kur geldi ve hiçbir işlem dışarıda kalmadı).
   * complete=false iken toplam GÖSTERİLMEZ: `loading` → yükleniyor, değilse → kur alınamadı.
   */
  fx: {
    approx: boolean;
    rateDate: string | null;
    loading: boolean;
    failed: boolean;
    complete: boolean;
  };
};

/**
 * Akış özetleri (ana sayfa, analiz, dışa aktarma) için ortak para birimi görünümü.
 * Ücretsiz: her para biriminin toplamı ayrı (seçiciyle). Premium: ek olarak "Tümü ≈" ana para
 * biriminde, işlem tarihindeki ECB kuruyla.
 */
export function useCurrencyView(items: Transaction[], from: string, to: string): CurrencyView {
  const main = useMainCurrency();
  const premium = useEntitlement('fx.convertedTotals');
  const stored = useAppStore((s) => s.viewCurrency);
  const setStored = useAppStore((s) => s.setViewCurrency);

  // Seçenekler döneme bağlı DEĞİL: ortak kaynak (hooks/useCurrencyOptions). Gün/Özel gibi kısa
  // dönemlerde seçici kaybolmaz, seçili para birimi kendiliğinden değişmez.
  const options = useCurrencyOptions(items);
  const dominant = useMemo(() => dominantCurrency(items), [items]);
  const view = resolveView({ view: stored, main, available: options, dominant, premium });
  const isAll = view === 'ALL';
  const combined = isAll && premium;
  const fxCurrencies = useMemo(
    () => (options.includes(main) ? options : [...options, main]),
    [options, main]
  );
  const series = useFxSeries(from, to, fxCurrencies, combined);

  const scope = useMemo(() => {
    if (!combined) return (txs: Transaction[]) => txs;
    return (txs: Transaction[]) => convertTransactions(txs, main, series.data).transactions;
  }, [combined, main, series.data]);

  const conversion = useMemo(
    () => (combined && series.data ? convertTransactions(items, main, series.data) : null),
    [combined, items, main, series.data]
  );
  const rateDate = conversion?.rateDate ?? null;
  // Kur gelmeden ya da bazı işlemler çevrilemezken toplam eksik olur → gösterilmez.
  const needsFx = combined && items.some((tx) => tx.currency !== main);
  const complete = !needsFx || (conversion != null && conversion.missing === 0);

  return {
    view,
    combined,
    split: isAll && !premium,
    currency: isAll ? main : view,
    options,
    premium,
    setView: (v) => setStored(v === main ? null : v),
    scope,
    fx: {
      approx: combined,
      rateDate,
      loading: needsFx && !series.data && !series.isError,
      failed: needsFx && !complete && !(!series.data && !series.isError),
      complete,
    },
  };
}

/**
 * Bakiye/abonelik gibi "bugünkü değer" toplamları için: güncel kurla ana para birimine çevirir.
 * Kur yoksa null (çağıran "Tümü"yü göstermez).
 */
export function useLatestConverter(enabled: boolean) {
  const main = useMainCurrency();
  const fx = useFxRates(enabled);
  return {
    main,
    rateDate: fx.data?.date ?? null,
    loading: enabled && fx.isLoading,
    convert: (amount: number, from: Currency) => convert(amount, from, main, fx.data),
  };
}

/**
 * Bütçe durumları (tek kural): bütçe kendi para biriminde kalır. Aynı para birimindeki harcama
 * her zaman sayılır. Başka para birimindeki harcama Premium'da işlem tarihindeki ECB kuruyla
 * çevrilip sayılır (yaklaşık); ücretsizde sayılmaz ve `otherCurrencyCount` ile belirtilir.
 */
export function useBudgetStatuses(
  budgets: CategoryBudget[],
  transactions: Transaction[],
  monthFrom: string
): BudgetStatus[] {
  const premium = useEntitlement('fx.convertedTotals');
  const mixed = useMemo(
    () =>
      budgets.some((b) =>
        transactions.some(
          (tx) => tx.kind === 'expense' && tx.categoryId === b.categoryId && tx.currency !== b.currency
        )
      ),
    [budgets, transactions]
  );
  const currencies = useMemo(
    () => distinctCurrencies([...transactions, ...budgets.map((b) => ({ currency: b.currency }))]),
    [transactions, budgets]
  );
  const today = toISODate(new Date());
  const series = useFxSeries(monthFrom, today, currencies, premium && mixed);
  return useMemo(() => {
    const asOf = fromISODate(monthFrom);
    return budgets.map((b) => {
      const plain = computeBudgetStatus(b, transactions, asOf);
      if (!premium || !series.data || !plain.otherCurrencyCount) return plain;
      const inCategory = transactions.filter((tx) => tx.categoryId === b.categoryId);
      const { transactions: converted } = convertTransactions(inCategory, b.currency, series.data);
      const status = computeBudgetStatus(b, converted, asOf);
      return { ...status, converted: (status.otherCurrencyCount ?? 0) < plain.otherCurrencyCount };
    });
  }, [budgets, transactions, monthFrom, premium, series.data]);
}
