import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { GOAL_ROW_INSET, GoalCard } from '@/components/goals/GoalCard';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, SectionTitle } from '@/components/ui/ListGroup';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useGoals, useRecentGoalContributions } from '@/hooks/useGoals';
import { computeGoalProgress, projectGoalDate } from '@/lib/goals';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Goal } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type GoalListProps = {
  onItemPress: (goal: Goal) => void;
  onAddPress: () => void;
};

/**
 * useGoals → hedef bölümleri. Aktif hedefler (son tarihe göre sıralı) ve tamamlananlar ayrı beyaz
 * gruplarda, ince çizgili ilerleme satırları olarak. Siyah kimlik hero'da kalır; liste sakin.
 * Bölüm başlıklarında sayı rozeti yok. Boşken kısa ifade + tek lime eylem.
 */
export function GoalList({ onItemPress, onAddPress }: GoalListProps) {
  const { t } = useTranslation();
  const locale = useAppStore((s) => s.locale);
  const reduceMotion = useReducedMotion();

  const { data: goals = [], isLoading } = useGoals();
  const { data: recent } = useRecentGoalContributions();
  const today = useMemo(() => new Date(), []);

  const { active, completed } = useMemo(() => {
    const all = goals.map((g) => computeGoalProgress(g, today));
    return { active: all.filter((p) => !p.isCompleted), completed: all.filter((p) => p.isCompleted) };
  }, [goals, today]);

  // Hedef başına son 90 günün katkıları → "bu hızla" tahmini.
  const projected = useMemo(() => {
    const map = new Map<string, string>();
    if (!recent) return map;
    for (const p of active) {
      const date = projectGoalDate({
        remaining: p.remaining,
        createdAt: p.goal.createdAt,
        contributions: recent.filter((c) => c.goalId === p.goal.id),
        today,
      });
      if (date) map.set(p.goal.id, date);
    }
    return map;
  }, [recent, active, today]);

  if (isLoading && goals.length === 0) {
    return (
      <View style={styles.loading}>
        <Spinner />
      </View>
    );
  }

  if (goals.length === 0) {
    return <GoalsEmptyState onPress={onAddPress} />;
  }

  return (
    <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)} style={styles.sections}>
      {active.length > 0 ? (
        <ListGroup title={t('goals.list.activeTitle', { defaultValue: 'Hedeflerin' })} inset={GOAL_ROW_INSET}>
          {active.map((p) => (
            <GoalCard
              key={p.goal.id}
              progress={p}
              locale={locale}
              projectedDate={projected.get(p.goal.id) ?? null}
              onPress={() => onItemPress(p.goal)}
            />
          ))}
        </ListGroup>
      ) : null}

      {completed.length > 0 ? (
        <ListGroup title={t('goals.list.completedTitle', { defaultValue: 'Tamamlananlar' })} inset={GOAL_ROW_INSET}>
          {completed.map((p) => (
            <GoalCard key={p.goal.id} progress={p} locale={locale} onPress={() => onItemPress(p.goal)} />
          ))}
        </ListGroup>
      ) : null}
    </Animated.View>
  );
}

/** Hiç hedef yokken: kısa ifade + lime CTA hap. Tüm kart dokunulabilir. */
function GoalsEmptyState({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.section}>
      <SectionTitle title={t('goals.list.activeTitle', { defaultValue: 'Hedeflerin' })} />
      <MotionPressable scaleTo={PRESS_SCALE.card}
        accessibilityRole="button"
        accessibilityLabel={t('goals.newGoalCta')}
        onPress={onPress}
        style={({ pressed }) => [
          styles.empty,
          { backgroundColor: colors.surfaceContainerLowest },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>{t('goals.empty')}</Text>
        <View style={[styles.emptyCta, { backgroundColor: colors.accent }]}>
          <Icon name="plus" size={18} color={colors.onAccent} strokeWidth={2.6} />
          <Text style={[styles.emptyCtaText, { color: colors.onAccent }]} numberOfLines={1}>
            {t('goals.newGoalCta')}
          </Text>
        </View>
      </MotionPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  sections: { gap: 26 },
  section: { gap: spacing.md },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 22,
    borderRadius: 26,
  },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  emptyCta: {
    marginTop: 10,
    alignSelf: 'stretch',
    height: 52,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyCtaText: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 16 },
});
