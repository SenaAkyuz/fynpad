import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';

import { useReportingCurrency, usePlanningData, useSafeToSpend } from '@/hooks/usePlanning';
import { formatCurrency, toISODate } from '@/lib/format';
import { fromCents, toCents } from '@/lib/money';
import { useEntitlement } from '@/lib/entitlements';
import { buildWidgetSnapshot } from '@/lib/widgetData';
import { saveWidgetSnapshot } from '@/lib/widgetStore';
import { widgetTexts } from '@/lib/widgetTexts';
import { useAppStore } from '@/stores/useAppStore';
import { useLockStore } from '@/stores/useLockStore';
import { usePremiumStore } from '@/stores/usePremiumStore';

/**
 * Oturum açıkken ana ekran widget özetini günceller (veri, dil veya kilit ayarı değişince).
 * Uygulama kilidi açıksa özet tutar içermez. Android ve iOS (WidgetKit).
 */
export function WidgetBootstrap() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  return <WidgetSync />;
}

function WidgetSync() {
  const locale = useAppStore((s) => s.locale);
  const lockEnabled = useLockStore((s) => s.lockEnabled);
  const lockReady = useLockStore((s) => s.initialized);
  const premiumReady = usePremiumStore((s) => s.hydrated);
  const premium = useEntitlement('widgets.home');
  const currency = useReportingCurrency();
  const { transactions, isLoading } = usePlanningData();
  const { value: safe } = useSafeToSpend(currency);
  const today = toISODate(new Date());

  const spentTodayCents = useMemo(
    () =>
      transactions
        .filter((tx) => tx.kind === 'expense' && tx.date === today && tx.currency === currency)
        .reduce((sum, tx) => sum + toCents(tx.amount), 0),
    [transactions, today, currency]
  );

  useEffect(() => {
    // Kilit durumu okunmadan yazma: kilitliyken tutar bir an bile diske düşmesin.
    if (!lockReady || !premiumReady || isLoading) return;
    const timer = setTimeout(() => {
      void saveWidgetSnapshot(
        buildWidgetSnapshot({
          signedIn: true,
          lockEnabled,
          premium,
          todayLeftCents: safe ? safe.todayLeftCents : null,
          spentTodayCents,
          format: (c) => formatCurrency(fromCents(c), currency, locale),
          texts: widgetTexts(),
        })
      ).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [
    lockReady,
    premiumReady,
    premium,
    isLoading,
    lockEnabled,
    safe,
    spentTodayCents,
    currency,
    locale,
  ]);

  return null;
}
