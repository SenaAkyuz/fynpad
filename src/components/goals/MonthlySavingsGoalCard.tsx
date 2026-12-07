import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatPercent } from '@/components/goals/GoalCard';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useGoals } from '@/hooks/useGoals';
import { useTransactions } from '@/hooks/useTransactions';
import {
  compareMonthlySavings,
  computeMonthlyNetSavings,
  computeMonthlySavingsRequired,
  type MonthlySavingsComparison,
} from '@/lib/analytics';
import { formatCurrency } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type MonthlySavingsGoalCardProps = {
  /**
   * true → kendi kartı olmadan, mürekkep toplam kartının içine (üstte ince çizgiyle) gömülü çizilir.
   * false (varsayılan) → bağımsız mürekkep kart.
   */
  embedded?: boolean;
};

/**
 * Aylık birikim hedefi (Part 14, Design B). OTOMATİK hesap — kullanıcı set etmez, tıklanamaz
 * (info-only). Gereken aylık birikim, son tarihli hedeflerin `monthlyNeeded` toplamından gelir;
 * bu ayki gerçek net birikimle kıyaslanır. Son tarihli hedef yoksa görünmez.
 * Kur dönüşümü YOK — her para birimi ayrı. Koyu (hero) zeminde çizilir.
 */
export function MonthlySavingsGoalCard({ embedded = false }: MonthlySavingsGoalCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const { data: goals = [] } = useGoals();
  const { data: transactions = [] } = useTransactions();

  const required = computeMonthlySavingsRequired(goals);
  if (!required.hasAnyDeadline) return null;

  const actual = computeMonthlyNetSavings(transactions);
  const comparisons = compareMonthlySavings(required, actual);
  if (comparisons.length === 0) return null;

  // Hero zemin her iki temada koyu → temadan bağımsız açık yeşil/kırmızı tonlar.
  const statusColor = (status: MonthlySavingsComparison['status']) =>
    status === 'behind' ? colors.tertiaryFixedDim : colors.secondaryFixedDim;

  const statusPill = (c: MonthlySavingsComparison, showPercent: boolean) => {
    const color = statusColor(c.status);
    return (
      <View style={[styles.pill, { backgroundColor: `${color}24` }]}>
        <Icon
          name={c.status === 'behind' ? 'alert-triangle' : 'check'}
          size={14}
          color={color}
          strokeWidth={2.5}
        />
        <Text variant="labelMd" style={[styles.pillText, { color }]} numberOfLines={1}>
          {showPercent ? formatPercent(c.percent, locale) : t(`goals.monthlySavings.status.${c.status}`)}
        </Text>
      </View>
    );
  };

  const label = (
    <Text variant="labelMd" style={[styles.label, { color: colors.onHeroVariant }]}>
      {t('goals.monthlySavings.label')}
    </Text>
  );

  let body;
  if (comparisons.length === 1) {
    // Tek para birimi → tek değer + durum rozeti.
    const c = comparisons[0];
    body = (
      <View style={styles.row}>
        <View style={styles.col}>
          {label}
          <AmountText
            amount={c.required}
            currency={c.currency}
            locale={locale}
            size={18}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
          />
        </View>
        {statusPill(c, false)}
      </View>
    );
  } else {
    // Çoklu para birimi → her biri ayrı satır (toplama/dönüşüm yok).
    body = (
      <View style={styles.multi}>
        {label}
        {comparisons.map((c) => (
          <View key={c.currency} style={styles.row}>
            <View style={styles.col}>
              <AmountText
                amount={c.required}
                currency={c.currency}
                locale={locale}
                size={16}
                color={colors.onHero}
                dimColor={colors.onHeroVariant}
              />
              <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                {t('goals.monthlySavings.thisMonth', {
                  actual: formatCurrency(c.actual, c.currency, locale),
                })}
              </Text>
            </View>
            {statusPill(c, true)}
          </View>
        ))}
      </View>
    );
  }

  if (embedded) {
    return (
      <>
        <View style={[styles.divider, { backgroundColor: colors.heroContainer }]} />
        {body}
      </>
    );
  }

  return <View style={[styles.card, { backgroundColor: colors.hero }]}>{body}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    padding: 20,
  },
  divider: { height: 1 },
  label: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  col: { flexShrink: 1, gap: 2 },
  multi: { gap: spacing.md },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  pillText: { fontSize: 13, lineHeight: 18 },
});
