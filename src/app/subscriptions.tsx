import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AdBannerInline } from '@/components/ads/AdBanner';
import { CurrencyScopeSelector } from '@/components/CurrencyScopeSelector';
import { SubscriptionGrowthChart } from '@/components/subscriptions/SubscriptionGrowthChart';
import { SubscriptionList } from '@/components/subscriptions/SubscriptionList';
import { SubscriptionSummaryCard } from '@/components/subscriptions/SubscriptionSummaryCard';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useProfile } from '@/hooks/useProfile';
import { useSubscriptions, useSubscriptionTotals } from '@/hooks/useSubscriptions';
import { distinctCurrencies } from '@/lib/currencyScope';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Subscription } from '@/types';
import { useAppStore } from '@/stores/useAppStore';

/**
 * Subscription Manager (Part 7, brief 4.4). Özet kart + büyüme grafiği (bar) + aktif abonelik
 * listesi + FAB. Tasarım: subscription_manager_*.html (clarification ile design kazandı).
 */
export default function SubscriptionsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);

  const { data: subscriptions = [], isLoading } = useSubscriptions();
  const { data: profile } = useProfile();

  // Dashboard/Analiz ile aynı raporlama para birimini paylaşır (ekranlar arası tutarlılık).
  const reportingCurrency = useAppStore((s) => s.reportingCurrency);
  const setReportingCurrency = useAppStore((s) => s.setReportingCurrency);
  const currency: Currency = reportingCurrency ?? profile?.defaultCurrency ?? 'TRY';

  // Seçici yalnızca birden fazla para biriminde abonelik varsa görünür (koşullu).
  const currencies = useMemo(() => distinctCurrencies(subscriptions), [subscriptions]);

  const { monthly, momPct, growthHistory, nextDue, count } = useSubscriptionTotals(subscriptions, currency);
  const hasSubs = subscriptions.length > 0;

  const openEdit = (sub: Subscription) => router.push(`/subscription-edit?id=${sub.id}`);

  return (
    <Screen edges={['top']}>
      {/* Artık tab değil, stack route (Settings → Abonelikler). Geri butonu ScreenHeader'da. */}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t('subscriptions.title')} subtitle={t('subscriptions.subtitle')} />

        <View style={styles.content}>
          <CurrencyScopeSelector
            currencies={currencies}
            value={currency}
            onChange={(c) => void setReportingCurrency(c)}
          />

          <SubscriptionSummaryCard
            totalMonthly={monthly}
            momPct={momPct}
            count={count}
            nextDue={nextDue}
            currency={currency}
            locale={locale}
          />

          <View style={styles.section}>
            {/* Ekleme yalnızca genel "+" (Quick Add → Yeni Abonelik Oluştur) üzerinden yapılır.
                Bu ekran salt görüntüleme + düzenleme; buradan ekleme girişi yok. */}
            <SectionTitle title={t('subscriptions.active')} />
            {isLoading && !hasSubs ? (
              <View style={styles.loading}>
                <Spinner />
              </View>
            ) : hasSubs ? (
              <SubscriptionList items={subscriptions} locale={locale} onItemPress={openEdit} />
            ) : (
              <View style={[styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainer }]}>
                  <Icon name="repeat" size={24} color={colors.onSurface} />
                </View>
                <Text variant="bodyLg" style={[styles.emptyText, styles.emptyTitle]}>
                  {t('subscriptions.empty')}
                </Text>
                <Text variant="bodyMd" color="onSurfaceVariant" style={styles.emptyText}>
                  {t('subscriptions.emptyHint')}
                </Text>
              </View>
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
    paddingHorizontal: spacing.containerMargin - 4,
    gap: 22,
  },
  section: {
    gap: spacing.md,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: spacing.lg + 4,
    borderRadius: radii.xl - 4,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  emptyText: {
    textAlign: 'center',
  },
});
