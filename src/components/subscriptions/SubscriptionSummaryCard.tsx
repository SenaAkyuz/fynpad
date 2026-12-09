import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CurrencyTotalLines, type CurrencyLine } from '@/components/CurrencyTotalLines';
import { ServiceIcon } from '@/components/subscriptions/ServiceIconPicker';
import { AmountText } from '@/components/ui/AmountText';
import { InfoButton } from '@/components/ui/InfoButton';
import { Text } from '@/components/ui/Text';
import { formatRelativeFuture } from '@/lib/format';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale, Subscription } from '@/types';

export type SubscriptionSummaryCardProps = {
  totalMonthly: number;
  momPct: number | null;
  nextDue: { subscription: Subscription; date: string } | null;
  currency: Currency;
  locale: Locale;
  /** Kurla çevrilmiş toplam: etikette "≈" görünür, kur açıklaması (i)'de. */
  approxNote?: string;
  /** Kur bekleniyor: tutar ve değişim yerine aynı ölçüde iskelet (yanlış toplam gösterilmez). */
  pending?: boolean;
  /** "Tümü" (ücretsiz): para birimi başına ayrı aylık toplamlar. */
  lines?: CurrencyLine[];
  /** Ayrı toplamların altındaki slot ("Tek toplamda gör · Premium"). */
  footer?: ReactNode;
};

/**
 * Üst özet (mürekkep kart, her iki temada koyu): aylık toplam + geçen aya göre değişim;
 * alt satır: sıradaki yenilenme (logo + ad + kalan süre).
 */
export function SubscriptionSummaryCard({
  totalMonthly,
  momPct,
  nextDue,
  currency,
  locale,
  approxNote,
  pending = false,
  lines,
  footer,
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
    trendColor = colors.onHeroNegative;
  } else {
    trendText = t('subscriptions.trend.down', {
      pct: fmtPct(momPct),
      vs: t('subscriptions.trend.vsLastMonth'),
    });
    trendColor = colors.onHeroPositive;
  }

  const nextDueValue = nextDue
    ? t('subscriptions.nextDueValue', {
        name: nextDue.subscription.serviceName,
        relative: formatRelativeFuture(nextDue.date, locale),
      })
    : t('subscriptions.noUpcoming');

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      <View style={styles.labelRow}>
        <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
          {approxNote || pending
            ? `${t('subscriptions.totalMonthly')}, ≈ ${currency}`
            : t('subscriptions.totalMonthly')}
        </Text>
        {approxNote && !pending ? (
          <InfoButton
            title={t('subscriptions.totalMonthly')}
            body={approxNote}
            color={colors.onHeroVariant}
            size={14}
          />
        ) : null}
      </View>

      {pending ? (
        <View accessible accessibilityLabel={t('currencies.fxLoading')} accessibilityState={{ busy: true }}>
          <View style={[styles.skelAmount, { backgroundColor: colors.heroContainer }]} />
          <View style={[styles.skelTrend, { backgroundColor: colors.heroContainer }]} />
        </View>
      ) : lines ? (
        <View>
          <CurrencyTotalLines lines={lines} locale={locale} size={36} />
          {footer}
        </View>
      ) : (
        <>
          {/* Kurla çevrilmiş toplam yaklaşıktır: kuruş gösterilmez. */}
          <AmountText
            amount={totalMonthly}
            currency={currency}
            locale={locale}
            size={40}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
            hideDecimals={!!approxNote}
          />

          <Text variant="bodyMd" style={[styles.trend, { color: trendColor }]}>
            {trendText}
          </Text>
        </>
      )}

      <View style={[styles.divider, { backgroundColor: colors.heroContainer }]} />

      {/* Sıradaki yenilenme: liste zaten adetleri gösterdiği için ayrı sayaç yok; lime yok. */}
      <View
        style={styles.next}
        accessible
        accessibilityLabel={`${t('subscriptions.nextDueLabel')}: ${nextDueValue}`}
      >
        {nextDue ? <ServiceIcon iconKey={nextDue.subscription.iconKey} size={36} /> : null}
        <View style={styles.nextTexts}>
          <Text variant="bodyMd" style={[styles.statLabel, { color: colors.onHeroVariant }]} numberOfLines={1}>
            {t('subscriptions.nextDueLabel')}
          </Text>
          <Text variant="bodyLg" numberOfLines={1} style={[styles.statValue, { color: colors.onHero }]}>
            {nextDue
              ? `${nextDue.subscription.serviceName} · ${formatRelativeFuture(nextDue.date, locale)}`
              : t('subscriptions.noUpcoming')}
          </Text>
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
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // İskelet: 40pt tutar + 18pt değişim satırıyla aynı yükseklik → kur gelince kayma olmaz.
  skelAmount: { height: 46, width: '52%', borderRadius: 10 },
  skelTrend: { height: 14, width: '34%', borderRadius: 5, marginTop: spacing.md + 2 },
  divider: {
    height: 1,
  },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
});
