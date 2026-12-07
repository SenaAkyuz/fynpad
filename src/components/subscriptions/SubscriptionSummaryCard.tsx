import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ServiceIcon } from '@/components/subscriptions/ServiceIconPicker';
import { AmountText } from '@/components/ui/AmountText';
import { Text } from '@/components/ui/Text';
import { formatRelativeFuture } from '@/lib/format';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale, Subscription } from '@/types';

/** Mürekkep zemin üstünde okunur gider / gelir tonları (maket). */
const ON_INK_EXPENSE = '#FF8A7E';
const ON_INK_INCOME = '#5BD68B';

export type SubscriptionSummaryCardProps = {
  totalMonthly: number;
  momPct: number | null;
  count: number;
  nextDue: { subscription: Subscription; date: string } | null;
  currency: Currency;
  locale: Locale;
};

/**
 * Üst özet (mürekkep kart, her iki temada koyu): aylık toplam + geçen aya göre değişim;
 * alt satır: aktif abonelik sayısı + sıradaki yenilenme (logo + kalan süre, lime).
 */
export function SubscriptionSummaryCard({
  totalMonthly,
  momPct,
  count,
  nextDue,
  currency,
  locale,
}: SubscriptionSummaryCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const fmtPct = (v: number) => {
    const s = Math.abs(v).toFixed(1);
    return locale === 'tr' ? s.replace('.', ',') : s;
  };

  // Koyu kartta okunur tonlar: artış (daha çok harcama) açık kırmızı, düşüş açık yeşil.
  let trendText: string;
  let trendColor: string;
  if (momPct == null) {
    trendText = t('subscriptions.trend.new');
    trendColor = colors.onHeroVariant;
  } else if (Math.abs(momPct) < 0.05) {
    trendText = t('subscriptions.trend.flat');
    trendColor = colors.onHeroVariant;
  } else if (momPct > 0) {
    trendText = t('subscriptions.trend.up', {
      pct: fmtPct(momPct),
      vs: t('subscriptions.trend.vsLastMonth'),
    });
    trendColor = ON_INK_EXPENSE;
  } else {
    trendText = t('subscriptions.trend.down', {
      pct: fmtPct(momPct),
      vs: t('subscriptions.trend.vsLastMonth'),
    });
    trendColor = ON_INK_INCOME;
  }

  const nextDueValue = nextDue
    ? t('subscriptions.nextDueValue', {
        name: nextDue.subscription.serviceName,
        relative: formatRelativeFuture(nextDue.date, locale),
      })
    : t('subscriptions.noUpcoming');

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
        {t('subscriptions.totalMonthly')}
      </Text>

      <AmountText
        amount={totalMonthly}
        currency={currency}
        locale={locale}
        size={40}
        color={colors.onHero}
        dimColor={colors.onHeroVariant}
      />

      <Text variant="bodyMd" style={[styles.trend, { color: trendColor }]}>
        {trendText}
      </Text>

      <View style={[styles.divider, { backgroundColor: colors.heroContainer }]} />

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text variant="bodyMd" style={[styles.statLabel, { color: colors.onHeroVariant }]}>
            {t('subscriptions.activeSubs')}
          </Text>
          <Text variant="bodyLg" style={[styles.statValue, { color: colors.onHero }]}>
            {count}
          </Text>
        </View>
        <View
          style={[styles.stat, styles.nextStat]}
          accessible
          accessibilityLabel={`${t('subscriptions.nextDueLabel')}: ${nextDueValue}`}
        >
          {nextDue ? <ServiceIcon iconKey={nextDue.subscription.iconKey} size={36} /> : null}
          <View style={styles.nextTexts}>
            <Text
              variant="bodyMd"
              style={[styles.statLabel, { color: colors.onHeroVariant }]}
              numberOfLines={1}
            >
              {t('subscriptions.nextDueLabel')}
            </Text>
            <Text
              variant="bodyLg"
              numberOfLines={1}
              style={[styles.statValue, styles.nextValue, { color: nextDue ? colors.accent : colors.onHero }]}
            >
              {nextDue ? formatRelativeFuture(nextDue.date, locale) : t('subscriptions.noUpcoming')}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    padding: spacing.lg + 4,
    gap: spacing.md,
  },
  trend: {
    fontSize: 13,
    lineHeight: 18,
  },
  divider: {
    height: 1,
  },
  statsRow: {
    flexDirection: 'row',
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  nextStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nextTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  statLabel: {
    fontSize: 13,
    lineHeight: 18,
  },
  statValue: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
  },
  nextValue: {
    fontSize: 16,
  },
});
