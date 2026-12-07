import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { getGoalIcon } from '@/components/goals/GoalIconPicker';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatAbsoluteDate, formatCurrency } from '@/lib/format';
import { computeProgressColorTier } from '@/lib/goals';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { GoalProgress, Locale } from '@/types';

/** Çeviri şablonundaki tutar yerini bulmak için görünmez işaret (escapeValue: false). */
const AMOUNT_MARK = '⁣AMT⁣';

/** Yüzde etiketi: TR "%58", EN "58%". */
export function formatPercent(percent: number, locale: Locale): string {
  const n = Math.round(percent);
  return locale === 'tr' ? `%${n}` : `${n}%`;
}

export type GoalCardProps = {
  progress: GoalProgress;
  locale: Locale;
  onPress: () => void;
};

/**
 * Hedef kartı (Design B, Goals.dc.html). Beyaz kart: yuvarlak ikon kutusu + ad/açıklama + son tarih;
 * "₺X biriktirildi · %" satırı, mürekkep ilerleme çubuğu (geride/urgent → gider kırmızısı,
 * tamamlandı → gelir yeşili), kalan tutar ve altta "N gün kaldı · Aylık X biriktir".
 */
export function GoalCard({ progress, locale, onPress }: GoalCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { goal, percent, isCompleted, isUrgent, daysUntilDeadline, monthlyNeeded } = progress;

  // Pace-based renk: geride (tempo gerisinde) ya da urgent → gider rengi; tamamlandı → gelir; aksi → mürekkep.
  const tier = computeProgressColorTier(goal);
  const fillColor = isCompleted
    ? colors.secondary
    : isUrgent || tier === 'behind'
      ? colors.tertiary
      : colors.onSurface;

  // Son tarih meta metni: gelecek → "N gün kaldı", geçmiş → "N gün geçti".
  let deadlineText: string | null = null;
  if (daysUntilDeadline !== null && !isCompleted) {
    deadlineText =
      daysUntilDeadline >= 0
        ? t('goals.daysLeft', { count: daysUntilDeadline })
        : t('goals.daysOverdue', { count: Math.abs(daysUntilDeadline) });
  }

  const monthlyText =
    monthlyNeeded != null
      ? t('goals.monthlyNeeded', {
          amount: formatCurrency(monthlyNeeded, goal.currency, locale),
        })
      : null;

  // Manuel birikim UX: hedefe ne kadar kaldığını net göster (mental disconnect'i azaltır).
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);

  // "{{amount}} biriktirildi" çevirisini tutar + kuyruk olarak böl; tutar AmountText ile çizilir.
  const savedTemplate = t('goals.savedAmount', { amount: AMOUNT_MARK });
  const [savedBefore = '', savedAfter = ''] = savedTemplate.includes(AMOUNT_MARK)
    ? savedTemplate.split(AMOUNT_MARK)
    : ['', ` ${savedTemplate}`];
  const percentLabel = formatPercent(percent, locale);

  const iconDef = getGoalIcon(goal.iconKey);
  const tileBg = isCompleted ? colors.secondaryContainer : colors.accent;
  const tileFg = isCompleted ? colors.onSecondaryContainer : colors.onAccent;

  const showFooter = isCompleted || !!deadlineText || !!monthlyText;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: tileBg }]}>
          <Icon name={iconDef.icon} size={21} color={tileFg} strokeWidth={1.9} />
        </View>
        <View style={styles.titleCol}>
          <Text variant="bodyLg" numberOfLines={1} style={styles.name}>
            {goal.name}
          </Text>
          {goal.description ? (
            <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1} style={styles.small}>
              {goal.description}
            </Text>
          ) : null}
        </View>
        {goal.targetDate ? (
          <View style={styles.dateBlock}>
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.dateLabel}>
              {t('goals.targetDateShort')}
            </Text>
            <Text variant="labelMd" style={styles.small}>
              {formatAbsoluteDate(goal.targetDate, locale)}
            </Text>
          </View>
        ) : (
          <Text variant="labelSm" color="onSurfaceVariant" style={styles.dateLabel}>
            {t('goals.noDeadline')}
          </Text>
        )}
      </View>

      <View style={styles.progressBlock}>
        <View style={styles.amountRow}>
          <Text variant="labelMd" color="onSurfaceVariant" numberOfLines={1} style={styles.flex}>
            {savedBefore}
            <AmountText
              amount={goal.currentAmount}
              currency={goal.currency}
              locale={locale}
              size={14}
              dimColor={colors.onSurface}
            />
            {savedAfter}
          </Text>
          <Text variant="labelMd" style={styles.percent}>
            {percentLabel}
          </Text>
        </View>

        <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
          <View
            style={[
              styles.fill,
              {
                width: `${Math.min(percent, 100)}%`,
                backgroundColor: fillColor,
              },
            ]}
          />
        </View>

        {!isCompleted && remaining > 0 ? (
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.small}>
            {t('goals.remaining', {
              amount: formatCurrency(remaining, goal.currency, locale),
            })}
          </Text>
        ) : null}
      </View>

      {showFooter ? (
        <>
          <View style={[styles.divider, { backgroundColor: colors.surfaceContainerHigh }]} />
          {isCompleted ? (
            <View style={styles.metaItem}>
              <Icon name="check" size={15} color={colors.secondary} strokeWidth={2.5} />
              <Text variant="labelMd" color="secondary" style={styles.completedText}>
                {t('goals.completed')}
              </Text>
            </View>
          ) : (
            <View style={styles.metaRow}>
              {deadlineText ? (
                <View style={styles.metaItem}>
                  <Icon
                    name="calendar"
                    size={14}
                    color={isUrgent ? colors.tertiary : colors.onSurfaceVariant}
                    strokeWidth={1.9}
                  />
                  <Text
                    variant="bodyMd"
                    color={isUrgent ? 'tertiary' : 'onSurfaceVariant'}
                    style={styles.small}
                  >
                    {deadlineText}
                  </Text>
                </View>
              ) : (
                <View />
              )}
              {monthlyText ? (
                <Text variant="labelMd" numberOfLines={1} style={[styles.small, styles.monthly]}>
                  {monthlyText}
                </Text>
              ) : null}
            </View>
          )}
        </>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    padding: spacing.lg,
    borderRadius: 20,
    gap: spacing.md,
  },
  pressed: { opacity: 0.92 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: { flex: 1, gap: 2 },
  name: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  small: { fontSize: 13, lineHeight: 18 },
  dateBlock: { alignItems: 'flex-end', gap: 2 },
  dateLabel: { fontFamily: 'Geist_400Regular', fontWeight: '400' },
  progressBlock: { gap: spacing.sm },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  percent: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  divider: { height: StyleSheet.hairlineWidth },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  monthly: { flexShrink: 1, textAlign: 'right' },
  completedText: {
    fontSize: 13,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
});
