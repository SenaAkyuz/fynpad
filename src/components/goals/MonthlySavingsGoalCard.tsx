import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatPercent } from '@/components/goals/GoalCard';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useGoals, useMonthGoalContributions } from '@/hooks/useGoals';
import {
  compareMonthlySavings,
  computeMonthlyGoalContributions,
  computeMonthlySavingsRequired,
  type MonthlySavingsComparison,
} from '@/lib/analytics';
import { formatCurrency } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { lightColors, radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const ON_INK_INCOME = lightColors.onHeroPositive;
const ON_INK_EXPENSE = lightColors.onHeroNegative;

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
export type MonthlySavingsRow = MonthlySavingsComparison & {
  /** false → bu ayın katkıları henüz yüklenmedi/alınamadı; durum ve "eklenen" tutar gösterilmez. */
  known: boolean;
};

export function useMonthlySavingsComparisons(): MonthlySavingsRow[] {
  const { data: goals = [] } = useGoals();
  const { data: contributions } = useMonthGoalContributions();
  const required = computeMonthlySavingsRequired(goals);
  if (!required.hasAnyDeadline) return [];
  // Gerçek birikim = bu ay hedeflere eklenen tutar (gelir−gider farkı değil).
  const known = !!contributions;
  const actual = computeMonthlyGoalContributions(contributions ?? [], goals);
  return compareMonthlySavings(required, actual).map((c) => ({ ...c, known }));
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
  // Somut durum: karşılandıysa "Karşılandı", değilse eksik tutar ("₺8.000 eksik").
  const statusText = (c: MonthlySavingsRow) =>
    c.actual >= c.required
      ? t('goals.monthlySavings.status.met')
      : t('goals.monthlySavings.status.missing', {
          amount: formatCurrency(c.required - c.actual, c.currency, locale),
        });

  const statusPill = (c: MonthlySavingsRow, showPercent: boolean, compact = false) => {
    if (!c.known) return null;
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
          {showPercent ? formatPercent(c.percent, locale) : statusText(c)}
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
    // Hero istatistik karosu: para birimi başına gereken aylık tutar, altında bu ay eklenen.
    // Geride kalınca eklenen satırı kırmızı; eksik tutar ayrıca yazılmaz (gereken ile tekrar olur).
    const addedLine = (c: MonthlySavingsRow) =>
      c.known ? (
        <Text
          style={[
            styles.statusWord,
            { color: c.status === 'behind' ? ON_INK_EXPENSE : colors.onHeroVariant },
          ]}
          numberOfLines={1}
        >
          {t('goals.monthlySavings.addedShort', { actual: formatCurrency(c.actual, c.currency, locale) })}
        </Text>
      ) : null;
    return (
      <View style={[styles.tile, { backgroundColor: colors.heroContainer }]}>
        {label}
        {comparisons.map((c) => (
          <View key={c.currency} style={styles.tileBlock}>
            <AmountText
              amount={c.required}
              currency={c.currency}
              locale={locale}
              size={comparisons.length === 1 ? 19 : 16}
              color={colors.onHero}
              dimColor={colors.onHeroVariant}
              hideDecimals
              shrinkToFit
              style={styles.shrink}
            />
            {addedLine(c)}
          </View>
        ))}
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
              {c.known ? (
                <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                  {t('goals.monthlySavings.thisMonth', {
                    actual: formatCurrency(c.actual, c.currency, locale),
                  })}
                </Text>
              ) : null}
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
  statusWord: { fontFamily: 'Geist_500Medium', fontWeight: '500', fontSize: 12, lineHeight: 16, flexShrink: 0 },
  tileBlock: { gap: 1 },
});
