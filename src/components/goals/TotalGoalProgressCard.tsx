import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatPercent } from '@/components/goals/GoalCard';
import { MonthlySavingsGoalCard } from '@/components/goals/MonthlySavingsGoalCard';
import { AmountText } from '@/components/ui/AmountText';
import { Text } from '@/components/ui/Text';
import { useGoals } from '@/hooks/useGoals';
import { formatCurrency } from '@/lib/format';
import { computeTotalGoalProgress, type CurrencyTotal } from '@/lib/goals';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type TotalGoalProgressCardProps = {
  /**
   * true → aylık birikim hedefi durumu (MonthlySavingsGoalCard) kartın altına, ince çizgiyle
   * ayrılmış olarak gömülür (Design B). Varsayılan false (eski davranış: yalnızca toplam).
   */
  includeMonthlySavings?: boolean;
};

/**
 * Toplam birikim kartı (Design B: mürekkep kart, lime ilerleme). Tek para birimi → büyük rakam =
 * TOPLAM BİRİKEN (saved) + "/ hedef" + bar. Çoklu para birimi → her biri ayrı satır (kur dönüşümü yok).
 */
export function TotalGoalProgressCard({ includeMonthlySavings = false }: TotalGoalProgressCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const { data: goals = [] } = useGoals();

  const progress = computeTotalGoalProgress(goals);

  // Hiç hedef yokken kart görünmez (tasarım: yalnızca New Goal CTA + boş liste durumu kalır).
  if (progress.totalGoals === 0) return null;

  const renderBar = (percent: number) => (
    <View style={styles.barRow}>
      <View style={[styles.track, { backgroundColor: colors.heroContainer }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.min(percent, 100)}%`,
              backgroundColor: colors.accent,
            },
          ]}
        />
      </View>
      <Text variant="labelMd" style={[styles.percent, { color: colors.onHero }]}>
        {formatPercent(percent, locale)}
      </Text>
    </View>
  );

  const label = (
    <Text variant="labelMd" style={[styles.label, { color: colors.onHeroVariant }]}>
      {t('goals.totalProgress.label')}
    </Text>
  );

  const monthly = includeMonthlySavings ? <MonthlySavingsGoalCard embedded /> : null;

  if (progress.isSingleCurrency) {
    const c = progress.byCurrency[0];
    return (
      <View style={[styles.card, { backgroundColor: colors.hero }]}>
        {label}
        <View style={styles.amountRow}>
          <AmountText
            amount={c.currentAmount}
            currency={c.currency}
            locale={locale}
            size={40}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
            style={styles.shrink}
          />
          <Text variant="bodyLg" style={{ color: colors.onHeroVariant }} numberOfLines={1}>
            {t('goals.totalProgress.ofTarget', {
              target: formatCurrency(c.targetAmount, c.currency, locale),
            })}
          </Text>
        </View>
        {renderBar(c.percent)}
        {monthly}
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      {label}
      {progress.byCurrency.map((c: CurrencyTotal) => (
        <View key={c.currency} style={styles.currencyRow}>
          <View style={styles.amountRow}>
            <AmountText
              amount={c.currentAmount}
              currency={c.currency}
              locale={locale}
              size={22}
              color={colors.onHero}
              dimColor={colors.onHeroVariant}
              style={styles.shrink}
            />
            <Text variant="labelMd" style={{ color: colors.onHeroVariant }} numberOfLines={1}>
              {t('goals.totalProgress.ofTarget', {
                target: formatCurrency(c.targetAmount, c.currency, locale),
              })}
            </Text>
          </View>
          {renderBar(c.percent)}
        </View>
      ))}
      {monthly}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    padding: 20,
    gap: 14,
  },
  label: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
  },
  shrink: { flexShrink: 1 },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  percent: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  currencyRow: {
    gap: spacing.sm,
  },
});
