import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { getGoalIcon } from '@/components/goals/GoalIconPicker';
import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatCurrency, formatMonthYear } from '@/lib/format';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { GoalProgress, Locale } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/** Yüzde etiketi: TR "%58", EN "58%". */
export function formatPercent(percent: number, locale: Locale): string {
  const n = Math.round(percent);
  // Eksi işareti yüzde işaretinden önce gelir: TR "−%7", EN "−7%".
  const sign = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  return locale === 'tr' ? `${sign}%${abs}` : `${sign}${abs}%`;
}

/** ListGroup içinde ayırıcının soldan girintisi (16 padding + 36 ikon + 12 boşluk). */
export const GOAL_ROW_INSET = 64;

export type GoalCardProps = {
  progress: GoalProgress;
  locale: Locale;
  onPress: () => void;
  /** Son katkı hızı sürerse hedefe ulaşma tarihi (YYYY-MM-DD); tahmin yoksa null. */
  projectedDate?: string | null;
};

/** Son tarih metni: "12 gün kaldı" / "3 gün geçti" / "Süre yok"; tamamlananda null. */
function useDeadline(progress: GoalProgress) {
  const { t } = useTranslation();
  const { daysUntilDeadline, isCompleted } = progress;
  if (isCompleted) return null;
  if (daysUntilDeadline === null) return { text: t('goals.noDeadline'), overdue: false };
  return daysUntilDeadline >= 0
    ? { text: t('goals.daysLeft', { count: daysUntilDeadline }), overdue: false }
    : { text: t('goals.daysOverdue', { count: Math.abs(daysUntilDeadline) }), overdue: true };
}

/**
 * Hedef satırı (ListGroup içinde, kendi zemini yok). Tek birincil rakam: kalan tutar ("kaldı").
 * Altında ince ilerleme çubuğu; en altta yüzde + son tarih (geçmişse kırmızı). Tamamlanan hedef:
 * yeşil onay, dolu yeşil çubuk, hedef tutar. Dokununca goal-edit (davranış değişmedi).
 */
export function GoalCard({ progress, locale, onPress, projectedDate = null }: GoalCardProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const { goal, percent, remaining, isCompleted } = progress;
  const deadline = useDeadline(progress);
  const iconDef = getGoalIcon(goal.iconKey);

  const pct = Math.round(percent);
  // "Bu hızla Mart 2027": son tarihi olmayan hedefte her zaman; son tarihli hedefte yalnız tempo
  // son tarihi kaçıracaksa (son tarih metninin yerine, uyarı renginde).
  const late = !!(projectedDate && goal.targetDate && projectedDate > goal.targetDate);
  const paceText =
    !isCompleted && projectedDate && (!goal.targetDate || late)
      ? t('goals.card.pace', { date: formatMonthYear(projectedDate, locale) })
      : null;
  // Ana ilerleme: koyu temada lime, açık temada mürekkep (lime beyaz zeminde okunmaz).
  const fill = isCompleted ? colors.secondary : resolved === 'dark' ? colors.accent : colors.onSurface;
  const width = `${Math.max(0, Math.min(isCompleted ? 100 : percent, 100))}%` as const;

  const a11y = [
    goal.name,
    formatPercent(percent, locale),
    isCompleted
      ? t('goals.completed')
      : t('goals.remaining', { amount: formatCurrency(remaining, goal.currency, locale) }),
    deadline?.text,
    paceText,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceContainerLow }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon
          name={isCompleted ? 'check' : iconDef.icon}
          size={18}
          color={isCompleted ? colors.secondary : colors.onSurface}
          strokeWidth={isCompleted ? 2.6 : 2}
        />
      </View>

      <View style={styles.body}>
        <View style={styles.line}>
          <Text style={[styles.name, { color: colors.onSurface }]} numberOfLines={1}>
            {goal.name}
          </Text>
          {/* Tutar ve ne olduğu yan yana: "₺15.700 kaldı" — etiket satırın dibinde kopuk kalmaz. */}
          <View style={styles.amountWrap}>
            <AmountText
              amount={isCompleted ? goal.targetAmount : remaining}
              currency={goal.currency}
              locale={locale}
              size={16}
              hideDecimals
              shrinkToFit
            />
            <Text style={[styles.meta, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
              {isCompleted
                ? t('goals.card.targetShort', { defaultValue: 'hedef' })
                : t('goals.card.remainingShort', { defaultValue: 'kaldı' })}
            </Text>
          </View>
        </View>

        <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
          <View style={[styles.fill, { width, backgroundColor: fill }]} />
        </View>

        {/* Altta tek satır: solda süre durumu, sağda yüzde (yüzde %0'da da yazılır, hizası sabit). */}
        <View style={styles.line}>
          <Text style={[styles.meta, styles.flex]} numberOfLines={1}>
            {isCompleted ? (
              <Text style={{ color: colors.secondary }}>{t('goals.completed')}</Text>
            ) : paceText ? (
              <Text style={{ color: late ? colors.tertiary : colors.onSurfaceVariant }}>{paceText}</Text>
            ) : deadline ? (
              <Text style={{ color: deadline.overdue ? colors.tertiary : colors.onSurfaceVariant }}>
                {deadline.text}
              </Text>
            ) : null}
          </Text>
          {!isCompleted ? (
            <Text style={[styles.meta, styles.metaStrong, { color: colors.onSurface }]}>
              {formatPercent(pct, locale)}
            </Text>
          ) : null}
        </View>
      </View>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 7 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
  },
  amountWrap: { flexShrink: 0, maxWidth: '60%', flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  meta: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 12, lineHeight: 16 },
  metaStrong: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontVariant: ['tabular-nums'] },
});
