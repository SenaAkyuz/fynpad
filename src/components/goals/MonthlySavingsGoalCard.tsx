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

const ON_INK_INCOME = '#5BD68B';
const ON_INK_EXPENSE = '#FF8A7E';

export type MonthlySavingsGoalCardProps = {
  /**
   * true → kendi kartı olmadan, mürekkep toplam kartının içine (üstte ince çizgiyle) gömülü çizilir.
   * false (varsayılan) → bağımsız mürekkep kart.
   */
  embedded?: boolean;
  /** 'tile' → hero içindeki heroContainer istatistik karosu (tur 4). `embedded`'dan önceliklidir. */
  variant?: 'card' | 'tile';
};

/**
 * Aylık birikim karşılaştırmaları (para birimi başına). Son tarihli hedef yoksa boş dizi.
 * Hero, karonun görünüp görünmeyeceğine bununla karar verir.
 */
export function useMonthlySavingsComparisons(): MonthlySavingsComparison[] {
  const { data: goals = [] } = useGoals();
  const { data: transactions = [] } = useTransactions();
  const required = computeMonthlySavingsRequired(goals);
  if (!required.hasAnyDeadline) return [];
  const actual = computeMonthlyNetSavings(transactions);
  return compareMonthlySavings(required, actual);
}

/**
 * Aylık birikim hedefi (Part 14, Design B). OTOMATİK hesap — kullanıcı set etmez, tıklanamaz
 * (info-only). Gereken aylık birikim, son tarihli hedeflerin `monthlyNeeded` toplamından gelir;
 * bu ayki gerçek net birikimle kıyaslanır. Son tarihli hedef yoksa görünmez.
 * Kur dönüşümü YOK — her para birimi ayrı. Koyu (hero) zeminde çizilir.
 */
export function MonthlySavingsGoalCard({ embedded = false, variant = 'card' }: MonthlySavingsGoalCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const comparisons = useMonthlySavingsComparisons();

  if (comparisons.length === 0) return null;

  // Hero zemin her iki temada koyu → maketteki mürekkep üstü gelir/gider tonları (#5BD68B / #FF8A7E).
  const statusColor = (status: MonthlySavingsComparison['status']) =>
    status === 'behind' ? ON_INK_EXPENSE : ON_INK_INCOME;

  const statusPill = (c: MonthlySavingsComparison, showPercent: boolean, compact = false) => {
    const color = statusColor(c.status);
    return (
      <View style={[styles.pill, compact && styles.pillCompact, { backgroundColor: `${color}24` }]}>
        <Icon
          name={c.status === 'behind' ? 'alert-triangle' : 'check'}
          size={compact ? 12 : 14}
          color={color}
          strokeWidth={2.5}
        />
        <Text
          variant="labelMd"
          style={[styles.pillText, compact && styles.pillTextCompact, { color }]}
          numberOfLines={1}
        >
          {showPercent ? formatPercent(c.percent, locale) : t(`goals.monthlySavings.status.${c.status}`)}
        </Text>
      </View>
    );
  };

  const label = (
    <Text variant="labelMd" style={[styles.label, { color: colors.onHeroVariant }]} numberOfLines={1}>
      {t('goals.monthlySavings.label')}
    </Text>
  );

  if (variant === 'tile') {
    // Hero istatistik karosu: etiket, gereken aylık tutar(lar), durum çipi (yeşil yolunda / coral geride).
    return (
      <View style={[styles.tile, { backgroundColor: colors.heroContainer }]}>
        {label}
        {comparisons.length === 1 ? (
          <>
            <AmountText
              amount={comparisons[0].required}
              currency={comparisons[0].currency}
              locale={locale}
              size={19}
              color={colors.onHero}
              dimColor={colors.onHeroVariant}
              hideDecimals
              shrinkToFit
            />
            <View style={styles.tilePill}>{statusPill(comparisons[0], false, true)}</View>
          </>
        ) : (
          comparisons.map((c) => (
            <View key={c.currency} style={styles.tileRow}>
              <AmountText
                amount={c.required}
                currency={c.currency}
                locale={locale}
                size={16}
                color={colors.onHero}
                dimColor={colors.onHeroVariant}
                hideDecimals
                shrinkToFit
                style={styles.shrink}
              />
              {statusPill(c, true, true)}
            </View>
          ))
        )}
      </View>
    );
  }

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
  shrink: { flexShrink: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  pillCompact: { gap: 4, paddingVertical: 4, paddingHorizontal: 8, flexShrink: 1 },
  pillText: { fontSize: 13, lineHeight: 18 },
  pillTextCompact: { fontSize: 12, lineHeight: 15, flexShrink: 1 },
  tile: { flex: 1.5, minWidth: 0, padding: 14, borderRadius: 20, gap: 6 },
  tilePill: { flexDirection: 'row', marginTop: 2 },
  tileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
