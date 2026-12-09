import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { formatPercent } from '@/components/goals/GoalCard';
import { MonthlySavingsGoalCard, useMonthlySavingsComparisons } from '@/components/goals/MonthlySavingsGoalCard';
import { ProgressRing } from '@/components/goals/ProgressRing';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useGoals } from '@/hooks/useGoals';
import { formatCurrency } from '@/lib/format';
import { computeTotalGoalProgress, type CurrencyTotal } from '@/lib/goals';
import { useAppStore } from '@/stores/useAppStore';
import { darkColors, radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Mürekkep zemin üstündeki olumlu yeşil (her iki temada hero koyu). */
const ON_INK_INCOME = '#5BD68B';

export type GoalsHeroProps = {
  /** "Yeni hedef" → goal-edit. */
  onAdd: () => void;
};

/**
 * Hedefler hero'su (tur 4, ana sayfa dili): başlık + lime "+" butonu, "Toplam birikim" etiketi,
 * büyük toplam biriken rakam + "/ hedef" ve lime yüzde halkası; altında istatistik karoları
 * (tamamlanan hedef sayısı + aylık birikim hedefi durumu). Çoklu para biriminde her biri ayrı
 * satır + lime çubuk (kur dönüşümü yok). Hedef yokken davetkâr başlık.
 */
export function GoalsHero({ onAdd }: GoalsHeroProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const { data: goals = [], isLoading } = useGoals();
  const comparisons = useMonthlySavingsComparisons();
  const { width } = useWindowDimensions();
  const ringSize = width < 360 ? 82 : 96;

  const progress = computeTotalGoalProgress(goals);
  const hasGoals = progress.totalGoals > 0;
  const activeCount = progress.totalGoals - progress.completedGoals;

  const header = (
    <View style={styles.header}>
      <Text style={[styles.title, { color: colors.onHero }]} accessibilityRole="header" numberOfLines={1}>
        {t('goals.title')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('goals.newGoalCta')}
        hitSlop={4}
        onPress={onAdd}
        style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.accent }, pressed && styles.pressed]}
      >
        <Icon name="plus" size={22} color={colors.onAccent} strokeWidth={2.6} />
      </Pressable>
    </View>
  );

  if (!hasGoals) {
    return (
      <View>
        {header}
        {isLoading ? (
          <View style={styles.loading}>
            <Spinner color={colors.onHeroVariant} />
          </View>
        ) : (
          <View style={styles.emptyBlock}>
            <Text style={[styles.emptyTitle, { color: colors.onHero }]}>
              {t('goals.hero.emptyTitle', { defaultValue: 'Hayallerin için biriktir' })}
            </Text>
            <Text style={[styles.label, { color: colors.onHeroVariant }]} numberOfLines={2}>
              {t('goals.hero.emptyLine', { defaultValue: 'Bir hedef koy, ilerlemeni adım adım izle.' })}
            </Text>
          </View>
        )}
      </View>
    );
  }

  const renderSingle = (c: CurrencyTotal) => (
    <View style={styles.singleRow}>
      <View style={styles.amountCol}>
        <AmountText
          amount={c.currentAmount}
          currency={c.currency}
          locale={locale}
          size={46}
          color={colors.onHero}
          dimColor={darkColors.outline}
        />
        <Text style={[styles.ofTarget, { color: colors.onHeroVariant }]} numberOfLines={1}>
          {t('goals.totalProgress.ofTarget', { target: formatCurrency(c.targetAmount, c.currency, locale) })}
        </Text>
      </View>
      <ProgressRing
        percent={c.percent}
        size={ringSize}
        stroke={9}
        color={colors.accent}
        trackColor={colors.heroContainer}
      >
        <Text style={[styles.ringPercent, { color: colors.onHero }]} maxFontSizeMultiplier={1.2}>
          {formatPercent(c.percent, locale)}
        </Text>
      </ProgressRing>
    </View>
  );

  const renderMulti = (list: CurrencyTotal[]) => (
    <View style={styles.multi}>
      {list.map((c) => (
        <View key={c.currency} style={styles.multiItem}>
          <View style={styles.multiAmountRow}>
            <AmountText
              amount={c.currentAmount}
              currency={c.currency}
              locale={locale}
              size={28}
              color={colors.onHero}
              dimColor={darkColors.outline}
              style={styles.shrink}
            />
            <Text style={[styles.ofTargetSm, { color: colors.onHeroVariant }]} numberOfLines={1}>
              {t('goals.totalProgress.ofTarget', { target: formatCurrency(c.targetAmount, c.currency, locale) })}
            </Text>
          </View>
          <View style={styles.barRow}>
            <View style={[styles.track, { backgroundColor: colors.heroContainer }]}>
              <View
                style={[styles.fill, { width: `${Math.min(c.percent, 100)}%`, backgroundColor: colors.accent }]}
              />
            </View>
            <Text style={[styles.barPercent, { color: colors.onHero }]}>{formatPercent(c.percent, locale)}</Text>
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <View>
      {header}

      <Text style={[styles.label, styles.labelTop, { color: colors.onHeroVariant }]} numberOfLines={1}>
        {t('goals.totalProgress.label')}
      </Text>

      {progress.isSingleCurrency ? renderSingle(progress.byCurrency[0]) : renderMulti(progress.byCurrency)}

      <View style={styles.tiles}>
        <View style={[styles.tile, { backgroundColor: colors.heroContainer }]}>
          <Text style={[styles.tileLabel, { color: colors.onHeroVariant }]} numberOfLines={1}>
            {t('goals.hero.completedLabel', { defaultValue: 'Tamamlanan' })}
          </Text>
          <View style={styles.tileValueRow}>
            <Text style={[styles.tileValue, styles.shrink, { color: colors.onHero }]} numberOfLines={1}>
              {progress.completedGoals}
              <Text style={{ color: colors.onHeroVariant }}>{` / ${progress.totalGoals}`}</Text>
            </Text>
            {progress.completedGoals > 0 ? (
              <View style={[styles.doneDot, { backgroundColor: `${ON_INK_INCOME}24` }]}>
                <Icon name="check" size={12} color={ON_INK_INCOME} strokeWidth={2.8} />
              </View>
            ) : null}
          </View>
        </View>

        {comparisons.length > 0 ? (
          <MonthlySavingsGoalCard variant="tile" />
        ) : (
          <View style={[styles.tile, styles.tileWide, { backgroundColor: colors.heroContainer }]}>
            <View style={styles.tileHead}>
              <Icon name="target" size={14} color={colors.accent} strokeWidth={2.2} />
              <Text style={[styles.tileLabel, { color: colors.onHeroVariant }]} numberOfLines={1}>
                {t('goals.hero.activeLabel', { defaultValue: 'Aktif hedef' })}
              </Text>
            </View>
            <Text style={[styles.tileValue, { color: colors.onHero }]} numberOfLines={1}>
              {activeCount}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  addBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  loading: { height: 150, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 15, lineHeight: 20 },
  labelTop: { marginTop: 26 },
  emptyBlock: { marginTop: 30, gap: 10, paddingBottom: 6 },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1.2,
  },
  singleRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 },
  amountCol: { flex: 1, minWidth: 0, gap: 4 },
  ofTarget: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 16, lineHeight: 22 },
  ringPercent: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 21,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  multi: { marginTop: 10, gap: 16 },
  multiItem: { gap: 8 },
  multiAmountRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  ofTargetSm: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 14, lineHeight: 20 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { flex: 1, height: 8, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  barPercent: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 14, fontVariant: ['tabular-nums'] },
  tiles: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 22 },
  tile: { flex: 1, minWidth: 0, padding: 14, borderRadius: 20, gap: 6 },
  tileWide: { flex: 1.5 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileValueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  doneDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 17, flexShrink: 1 },
  tileValue: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
});
