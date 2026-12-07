import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { GoalCard } from '@/components/goals/GoalCard';
import { Icon } from '@/components/ui/Icon';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useGoals } from '@/hooks/useGoals';
import { computeGoalProgress } from '@/lib/goals';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Goal } from '@/types';
import { useAppStore } from '@/stores/useAppStore';

export type GoalListProps = {
  onItemPress: (goal: Goal) => void;
  onAddPress: () => void;
};

/** useGoals → kartlar. Boşken design empty state; doluyken kartlar + sonda "Yeni Hedef" CTA. */
export function GoalList({ onItemPress, onAddPress }: GoalListProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);

  const { data: goals = [], isLoading } = useGoals();
  const today = useMemo(() => new Date(), []);

  if (isLoading && goals.length === 0) {
    return (
      <View style={styles.loading}>
        <Spinner />
      </View>
    );
  }

  if (goals.length === 0) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onAddPress}
        style={({ pressed }) => [
          styles.empty,
          { backgroundColor: colors.surfaceContainerLowest },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainer }]}>
          <Icon name="target" size={26} color={colors.onSurface} strokeWidth={1.9} />
        </View>
        <Text variant="bodyLg" style={[styles.center, styles.emptyTitle]}>
          {t('goals.empty')}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.center}>
          {t('goals.emptyHint')}
        </Text>
      </Pressable>
    );
  }

  // Ekleme girişi (dashed "Yeni Hedef" CTA) artık liste ÜSTÜNDE NewGoalCTACard ile sağlanıyor;
  // burada tekrar etmeyiz — sadece kartları sıralarız.
  return (
    <View style={styles.list}>
      {goals.map((goal) => (
        <GoalCard
          key={goal.id}
          progress={computeGoalProgress(goal, today)}
          locale={locale}
          onPress={() => onItemPress(goal)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  list: {
    gap: 14,
  },
  center: {
    textAlign: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: 20,
  },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  pressed: { opacity: 0.92 },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
});
