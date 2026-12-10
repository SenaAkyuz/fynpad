import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Insight } from '@/types';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type InsightCardProps = {
  insight: Insight;
  /**
   * 'row' (varsayılan): zeminsiz kompakt satır — ListGroup içinde kullanılır (ayırıcıları grup çizer).
   * 'card': aynı satır, kendi beyaz yuvarlak zemininde.
   */
  variant?: 'card' | 'row';
};

/** ListGroup içinde ayırıcının soldan girintisi (16 padding + 18 ikon + 12 boşluk). */
export const INSIGHT_ROW_INSET = 46;

/** Uzun açıklama yerine satır için tek kısa satır (aynı parametrelerden). */
function shortLine(insight: Insight, t: TFunction): string {
  const p = insight.descParams ?? {};
  switch (insight.kind) {
    case 'budget_exceeded':
      return t('insights.short.budgetExceeded', { ...p, defaultValue: '{{amount}} fazla' });
    case 'above_average_spending':
      return t('insights.short.aboveAverage', { ...p, defaultValue: 'Ortalamanın %{{pct}} üstünde' });
    case 'subscription_review':
      return t('insights.short.subscriptionReview', { ...p, defaultValue: '{{months}} aydır aktif' });
    case 'goal_deadline':
      return t('insights.short.goalDeadline', { ...p, defaultValue: '{{days}} gün kaldı · %{{percent}}' });
    case 'required_monthly_savings':
      return t('insights.short.requiredMonthlySavings', { ...p, defaultValue: 'Ayda {{amount}}' });
    case 'monthly_savings_check':
      return t('insights.short.monthlySavingsCheck', { ...p, defaultValue: '{{actual}} / {{required}}' });
    default:
      return t(insight.descKey, p);
  }
}

/**
 * Akıllı uyarı satırı: karosuz küçük sistem ikonu (uyarıda kırmızı, diğerlerinde ikincil mürekkep),
 * başlık + tek kısa satır (uzun açıklama yok), eylem varsa chevron. Tap → ilgili ekran.
 */
export function InsightCard({ insight, variant = 'row' }: InsightCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const hasAction = !!insight.actionTarget;
  const warning = insight.severity === 'warning';
  const title = t(insight.titleKey, insight.titleParams);
  const line = shortLine(insight, t);

  const onPress = () => {
    if (insight.actionTarget) {
      router.push(insight.actionTarget as never);
    }
  };

  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole={hasAction ? 'button' : undefined}
      accessibilityLabel={`${title}, ${line}`}
      accessibilityHint={hasAction && insight.actionLabelKey ? t(insight.actionLabelKey) : undefined}
      disabled={!hasAction}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        variant === 'card' && [styles.card, { backgroundColor: colors.surfaceContainerLowest }],
        pressed && { backgroundColor: colors.surfaceContainerLow },
      ]}
    >
      <Icon
        name={(insight.iconName ?? 'activity') as IconName}
        size={18}
        color={warning ? colors.tertiary : colors.onSurfaceVariant}
        strokeWidth={2}
      />
      <View style={styles.body}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        <Text numberOfLines={2} style={[styles.desc, { color: colors.onSurfaceVariant }]}>
          {line}
        </Text>
      </View>
      {hasAction ? <Icon name="chevron-right" size={18} color={colors.outline} /> : null}
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: spacing.lg,
  },
  card: {
    borderRadius: 20,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  desc: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
});
