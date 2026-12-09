import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AdBannerInline } from '@/components/ads/AdBanner';
import { CurrencyScopeSelector } from '@/components/CurrencyScopeSelector';
import { SubscriptionGrowthChart } from '@/components/subscriptions/SubscriptionGrowthChart';
import { SubscriptionList } from '@/components/subscriptions/SubscriptionList';
import { SubscriptionSummaryCard } from '@/components/subscriptions/SubscriptionSummaryCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useRequirePremium } from '@/components/premium/PremiumGate';
import { useBottomInsetPadding } from '@/hooks/useBottomInsetPadding';
import { dominantCurrency, resolveView, useLatestConverter } from '@/hooks/useCurrencyView';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useEntitlement } from '@/lib/entitlements';
import { formatAbsoluteDate } from '@/lib/format';
import { useSubscriptions, useSubscriptionTotals } from '@/hooks/useSubscriptions';
import { subscriptionsInCurrency } from '@/lib/subscriptions';
import { distinctCurrencies } from '@/lib/currencyScope';
import { spacing } from '@/theme/tokens';
import type { Currency, Subscription } from '@/types';
import { useAppStore } from '@/stores/useAppStore';
import { useRouter } from '@/lib/navigation';

/**
 * Subscription Manager (Part 7, brief 4.4). Özet kart + büyüme grafiği (bar) + aktif abonelik
 * listesi + FAB. Tasarım: subscription_manager_*.html (clarification ile design kazandı).
 */
export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  const bottomPad = useBottomInsetPadding();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);

  const { data: subscriptions = [], isLoading } = useSubscriptions();
  // Görünüm ana sayfa/analizle ortak: para birimi başına ayrı toplam; Premium'da "Tümü" ana para
  // biriminde. Abonelik gelecekteki ödeme olduğu için GÜNCEL ECB kuruyla çevrilir.
  const main = useMainCurrency();
  const premium = useEntitlement('fx.convertedTotals');
  const stored = useAppStore((s) => s.viewCurrency);
  const setStored = useAppStore((s) => s.setViewCurrency);
  const currencies = useMemo(() => distinctCurrencies(subscriptions), [subscriptions]);
  const view = resolveView({
    view: stored,
    main,
    available: currencies,
    dominant: dominantCurrency(subscriptions),
    premium,
  });
  const isAll = view === 'ALL';
  const fx = useLatestConverter(isAll);
  const currency: Currency = isAll ? main : view;
  const requireFx = useRequirePremium('fx.convertedTotals');
  const { scoped, missing } = useMemo(() => {
    if (!isAll) return { scoped: subscriptions, missing: [] as Currency[] };
    const out: Subscription[] = [];
    const miss = new Set<Currency>();
    for (const s of subscriptions) {
      const amount = fx.convert(s.amount, s.currency);
      if (amount != null) out.push({ ...s, amount, currency: main });
      else miss.add(s.currency);
    }
    return { scoped: out, missing: [...miss] };
    // fx.convert kur verisine bağlıdır; rateDate değişince yeniden hesaplanır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAll, subscriptions, main, fx.rateDate]);
  // "Tümü"de kur yokken toplam yalnızca ana para birimini kapsar → yanlış toplam. Yüklenirken
  // iskelet, alınamazsa kart yerine uyarı gösterilir.
  const fxPending = isAll && !fx.rateDate && fx.loading;
  const fxFailed = isAll && !fx.rateDate && !fx.loading;

  const { monthly, momPct, growthHistory, nextDue } = useSubscriptionTotals(scoped, currency);
  const hasSubs = subscriptions.length > 0;
  // Liste, özet kartındaki sayı/toplamla aynı kapsamda: tek para biriminde yalnızca o birim.
  const listItems = useMemo(
    () => (isAll ? subscriptions : subscriptionsInCurrency(subscriptions, currency)),
    [isAll, subscriptions, currency]
  );

  const openEdit = (sub: Subscription) => router.push(`/subscription-edit?id=${sub.id}`);

  return (
    <Screen edges={['top']}>
      {/* Artık tab değil, stack route (Settings → Abonelikler). Geri butonu ScreenHeader'da. */}
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={t('subscriptions.title')}
          right={
            <IconButton
              icon="plus"
              accessibilityLabel={t('subscriptions.add')}
              onPress={() => router.push('/subscription-edit')}
            />
          }
        />

        <View style={styles.content}>
          <CurrencyScopeSelector
            currencies={currencies}
            value={view}
            onChange={(v) => setStored(v === main ? null : v)}
            allLocked={!premium}
            onLockedAll={requireFx}
          />

          {fxFailed ? (
            <Text variant="labelMd" color="error">
              {t('currencies.fxFailed')}
            </Text>
          ) : (
            <SubscriptionSummaryCard
              totalMonthly={monthly}
              momPct={momPct}
              nextDue={nextDue}
              currency={currency}
              locale={locale}
              pending={fxPending}
              approxNote={
                isAll && fx.rateDate
                  ? t('currencies.approxNoteLatest', { date: formatAbsoluteDate(fx.rateDate, locale) })
                  : undefined
              }
            />
          )}
          {isAll && fx.rateDate && missing.length > 0 ? (
            <Text variant="labelSm" color="error">
              {t('netWorth.fxMissing', { list: missing.join(', ') })}
            </Text>
          ) : null}

          <View style={styles.section}>
            {/* Ekleme: başlıktaki "+" (diğer liste ekranlarıyla aynı) veya hızlı eklemedeki Abonelikler. */}
            <SectionTitle title={t('subscriptions.active')} />
            {isLoading && !hasSubs ? (
              <View style={styles.loading}>
                <Spinner />
              </View>
            ) : hasSubs ? (
              <SubscriptionList items={listItems} locale={locale} onItemPress={openEdit} />
            ) : (
              <EmptyState
                icon="credit-card"
                title={t('subscriptions.empty')}
                action={{
                  label: t('subscriptions.add'),
                  icon: 'plus',
                  onPress: () => router.push('/subscription-edit'),
                }}
              />
            )}
          </View>

          {hasSubs ? (
            <View style={styles.section}>
              <SectionTitle title={t('subscriptions.growth')} />
              <SubscriptionGrowthChart data={growthHistory} locale={locale} />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <AdBannerInline bottomInset />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing['2xl'],
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: 2,
    gap: 22,
  },
  section: {
    gap: spacing.md,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
});
