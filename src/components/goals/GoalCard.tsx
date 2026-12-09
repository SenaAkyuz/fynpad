import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { getGoalIcon } from '@/components/goals/GoalIconPicker';
import { ProgressRing } from '@/components/goals/ProgressRing';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatCurrency } from '@/lib/format';
import { radii } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { GoalProgress, Locale } from '@/types';

/** Mürekkep zemin üstündeki uyarı tonu (her iki temada hero koyu). */
const ON_INK_EXPENSE = '#FF8A7E';

/** Yüzde etiketi: TR "%58", EN "58%". */
export function formatPercent(percent: number, locale: Locale): string {
  const n = Math.round(percent);
  // Eksi işareti yüzde işaretinden önce gelir: TR "−%7", EN "−7%".
  const sign = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  return locale === 'tr' ? `${sign}%${abs}` : `${sign}${abs}%`;
}

export type GoalCardProps = {
  progress: GoalProgress;
  locale: Locale;
  onPress: () => void;
  /**
   * 'row' (varsayılan): tam genişlik beyaz kart (halka + ad + son tarih + kalan).
   * 'feature': mürekkep öne çıkan kart (en yakın hedef) — lime halka, büyük kalan tutar.
   * 'tile': 2 sütunlu ızgara için kompakt beyaz kart.
   */
  variant?: 'row' | 'feature' | 'tile';
};

/** Son tarih çipi metni: "12 gün kaldı" / "3 gün geçti" / "Süre yok"; tamamlananda null. */
function useDeadline(progress: GoalProgress) {
  const { t } = useTranslation();
  const { daysUntilDeadline, isCompleted } = progress;
  if (isCompleted) return null;
  if (daysUntilDeadline === null) return { text: t('goals.noDeadline'), overdue: false, none: true };
  return daysUntilDeadline >= 0
    ? { text: t('goals.daysLeft', { count: daysUntilDeadline }), overdue: false, none: false }
    : { text: t('goals.daysOverdue', { count: Math.abs(daysUntilDeadline) }), overdue: true, none: false };
}

/**
 * Hedef kartı (tur 4). Üç görünüm: mürekkep öne çıkan kart, beyaz satır kartı ve ızgara karosu.
 * Her birinde ilerleme halkası, büyük kalan tutar ve son tarih çipi; tamamlanan hedef yeşil
 * tint zemin + onay işaretiyle çizilir. Dokununca goal-edit (davranış değişmedi).
 */
export function GoalCard({ progress, locale, onPress, variant = 'row' }: GoalCardProps) {
  if (variant === 'feature' && !progress.isCompleted) {
    return <FeatureGoalCard progress={progress} locale={locale} onPress={onPress} />;
  }
  if (variant === 'tile') {
    return <TileGoalCard progress={progress} locale={locale} onPress={onPress} />;
  }
  return <RowGoalCard progress={progress} locale={locale} onPress={onPress} />;
}

type InnerProps = Omit<GoalCardProps, 'variant'>;

function useA11yLabel({ progress, locale }: InnerProps) {
  const { t } = useTranslation();
  const { goal, percent, isCompleted } = progress;
  const parts = [goal.name, formatPercent(percent, locale)];
  if (isCompleted) parts.push(t('goals.completed'));
  else parts.push(t('goals.remaining', { amount: formatCurrency(progress.remaining, goal.currency, locale) }));
  return parts.join(', ');
}

/* ---------- Öne çıkan (mürekkep) kart ---------- */

function FeatureGoalCard({ progress, locale, onPress }: InnerProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { goal, percent, remaining, monthlyNeeded } = progress;
  const deadline = useDeadline(progress);
  const iconDef = getGoalIcon(goal.iconKey);
  const a11y = useA11yLabel({ progress, locale, onPress });
  const { width } = useWindowDimensions();
  const ringSize = width < 360 ? 76 : 88;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.feature, { backgroundColor: colors.hero }, pressed && styles.pressed]}
    >
      <View style={styles.featureTop}>
        <View style={[styles.featureIcon, { backgroundColor: colors.accent }]}>
          <Icon name={iconDef.icon} size={21} color={colors.onAccent} strokeWidth={2} />
        </View>
        <View style={styles.titleCol}>
          <Text style={[styles.featureName, { color: colors.onHero }]} numberOfLines={1}>
            {goal.name}
          </Text>
          {goal.description ? (
            <Text style={[styles.small, { color: colors.onHeroVariant }]} numberOfLines={1}>
              {goal.description}
            </Text>
          ) : null}
        </View>
        {deadline ? (
          <View style={[styles.chip, { backgroundColor: colors.heroContainer }]}>
            <Icon
              name={deadline.overdue ? 'alert-triangle' : 'calendar'}
              size={13}
              color={deadline.overdue ? ON_INK_EXPENSE : colors.onHeroVariant}
              strokeWidth={2}
            />
            <Text
              style={[styles.chipText, { color: deadline.overdue ? ON_INK_EXPENSE : colors.onHero }]}
              numberOfLines={1}
            >
              {deadline.text}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.featureMid}>
        <View style={styles.featureAmountCol}>
          <Text style={[styles.small, { color: colors.onHeroVariant }]} numberOfLines={1}>
            {t('goals.card.remainingLabel', { defaultValue: 'Kalan' })}
          </Text>
          <AmountText
            amount={remaining}
            currency={goal.currency}
            locale={locale}
            size={36}
            color={colors.onHero}
            dimColor={colors.onHeroVariant}
          />
          <Text style={[styles.small, { color: colors.onHeroVariant }]} numberOfLines={1}>
            {t('goals.savedAmount', { amount: formatCurrency(goal.currentAmount, goal.currency, locale) })}
          </Text>
        </View>
        <ProgressRing
          percent={percent}
          size={ringSize}
          stroke={8}
          color={colors.accent}
          trackColor={colors.heroContainer}
        >
          <Text style={[styles.ringPercentLg, { color: colors.onHero }]} maxFontSizeMultiplier={1.2}>
            {formatPercent(percent, locale)}
          </Text>
        </ProgressRing>
      </View>

      {monthlyNeeded != null ? (
        <View style={[styles.featureMonthly, { backgroundColor: colors.heroContainer }]}>
          <Icon name="trending-up" size={15} color={colors.accent} strokeWidth={2.2} />
          <Text style={[styles.chipText, styles.flex, { color: colors.onHero }]} numberOfLines={1}>
            {t('goals.monthlyNeeded', { amount: formatCurrency(monthlyNeeded, goal.currency, locale) })}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ---------- Izgara karosu ---------- */

function TileGoalCard({ progress, locale, onPress }: InnerProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const green = getTone('green', resolved === 'dark');
  const coral = getTone('coral', resolved === 'dark');
  const { goal, percent, remaining, isCompleted } = progress;
  const deadline = useDeadline(progress);
  const iconDef = getGoalIcon(goal.iconKey);
  const a11y = useA11yLabel({ progress, locale, onPress });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.tileTop}>
        <ProgressRing
          percent={isCompleted ? 100 : percent}
          size={50}
          stroke={5}
          color={green.fg}
          trackColor={isCompleted ? colors.surfaceContainerLowest : colors.surfaceContainer}
        >
          <Icon
            name={isCompleted ? 'check' : iconDef.icon}
            size={19}
            color={isCompleted ? green.fg : colors.onSurface}
            strokeWidth={isCompleted ? 2.6 : 1.9}
          />
        </ProgressRing>
        {!isCompleted ? (
          <Text style={[styles.tilePercent, { color: colors.onSurface }]} maxFontSizeMultiplier={1.3}>
            {formatPercent(percent, locale)}
          </Text>
        ) : null}
      </View>

      <Text style={[styles.tileName, { color: colors.onSurface }]} numberOfLines={1}>
        {goal.name}
      </Text>

      <View style={styles.tileAmount}>
        <AmountText
          amount={isCompleted ? goal.targetAmount : remaining}
          currency={goal.currency}
          locale={locale}
          size={21}
          shrinkToFit
          hideDecimals
        />
        <Text
          style={[styles.caption, { color: isCompleted ? green.fg : colors.onSurfaceVariant }]}
          numberOfLines={1}
        >
          {isCompleted ? t('goals.completed') : t('goals.card.remainingShort', { defaultValue: 'kaldı' })}
        </Text>
      </View>

      {deadline ? (
        <View
          style={[
            styles.chip,
            styles.chipSelf,
            { backgroundColor: deadline.overdue ? coral.bg : colors.surfaceContainer },
          ]}
        >
          <Icon
            name={deadline.overdue ? 'alert-triangle' : 'calendar'}
            size={12}
            color={deadline.overdue ? coral.fg : colors.onSurfaceVariant}
            strokeWidth={2}
          />
          <Text
            style={[styles.chipTextSm, { color: deadline.overdue ? coral.fg : colors.onSurfaceVariant }]}
            numberOfLines={1}
          >
            {deadline.text}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ---------- Tam genişlik satır kartı ---------- */

function RowGoalCard({ progress, locale, onPress }: InnerProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const green = getTone('green', resolved === 'dark');
  const coral = getTone('coral', resolved === 'dark');
  const { goal, percent, remaining, isCompleted } = progress;
  const deadline = useDeadline(progress);
  const iconDef = getGoalIcon(goal.iconKey);
  const a11y = useA11yLabel({ progress, locale, onPress });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <ProgressRing
        percent={isCompleted ? 100 : percent}
        size={56}
        stroke={6}
        color={green.fg}
        trackColor={isCompleted ? colors.surfaceContainerLowest : colors.surfaceContainer}
      >
        <Icon
          name={isCompleted ? 'check' : iconDef.icon}
          size={20}
          color={isCompleted ? green.fg : colors.onSurface}
          strokeWidth={isCompleted ? 2.6 : 1.9}
        />
      </ProgressRing>

      <View style={styles.rowMid}>
        <Text style={[styles.rowName, { color: colors.onSurface }]} numberOfLines={1}>
          {goal.name}
        </Text>
        <View style={styles.rowMeta}>
          {isCompleted ? (
            <View style={[styles.chip, { backgroundColor: colors.surfaceContainerLowest }]}>
              <Icon name="check" size={12} color={green.fg} strokeWidth={2.6} />
              <Text style={[styles.chipTextSm, { color: green.fg }]} numberOfLines={1}>
                {t('goals.completed')}
              </Text>
            </View>
          ) : (
            <>
              <Text style={[styles.rowPercent, { color: colors.onSurface }]}>
                {formatPercent(percent, locale)}
              </Text>
              {deadline ? (
                <View
                  style={[
                    styles.chip,
                    styles.shrink,
                    { backgroundColor: deadline.overdue ? coral.bg : colors.surfaceContainer },
                  ]}
                >
                  <Icon
                    name={deadline.overdue ? 'alert-triangle' : 'calendar'}
                    size={12}
                    color={deadline.overdue ? coral.fg : colors.onSurfaceVariant}
                    strokeWidth={2}
                  />
                  <Text
                    style={[styles.chipTextSm, { color: deadline.overdue ? coral.fg : colors.onSurfaceVariant }]}
                    numberOfLines={1}
                  >
                    {deadline.text}
                  </Text>
                </View>
              ) : null}
            </>
          )}
        </View>
      </View>

      <View style={styles.rowRight}>
        <AmountText
          amount={isCompleted ? goal.targetAmount : remaining}
          currency={goal.currency}
          locale={locale}
          size={18}
          shrinkToFit
          hideDecimals
          style={styles.rightText}
        />
        <Text style={[styles.caption, styles.rightText, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
          {isCompleted
            ? t('goals.card.targetShort', { defaultValue: 'hedef' })
            : t('goals.card.remainingShort', { defaultValue: 'kaldı' })}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  titleCol: { flex: 1, minWidth: 0, gap: 2 },
  small: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 12, lineHeight: 16 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  chipSelf: { alignSelf: 'flex-start', maxWidth: '100%', height: 26, paddingHorizontal: 9 },
  chipText: { fontFamily: 'Geist_500Medium', fontWeight: '500', fontSize: 13, lineHeight: 16, flexShrink: 1 },
  chipTextSm: { fontFamily: 'Geist_500Medium', fontWeight: '500', fontSize: 12, lineHeight: 15, flexShrink: 1 },

  // feature
  feature: { borderRadius: 26, padding: 20, gap: 20 },
  featureTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  featureName: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  featureMid: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  featureAmountCol: { flex: 1, minWidth: 0, gap: 4 },
  ringPercentLg: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 19,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  featureMonthly: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginTop: -4,
  },

  // tile
  tile: { flex: 1, minWidth: 0, borderRadius: 22, padding: 14, gap: 10 },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  tilePercent: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  tileName: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 15, lineHeight: 20, marginTop: 2 },
  tileAmount: { gap: 1 },

  // row
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 16 },
  rowMid: { flex: 1, minWidth: 0, gap: 6 },
  rowName: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 16, lineHeight: 21 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowPercent: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  rowRight: { alignItems: 'flex-end', maxWidth: '38%', gap: 1 },
  rightText: { textAlign: 'right' },
});
