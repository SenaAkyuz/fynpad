import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { GoalCard } from '@/components/goals/GoalCard';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useGoals } from '@/hooks/useGoals';
import { computeGoalProgress } from '@/lib/goals';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Goal, GoalProgress } from '@/types';

export type GoalListProps = {
  onItemPress: (goal: Goal) => void;
  onAddPress: () => void;
};

/**
 * useGoals → hedef bölümleri (tur 4). Aktif hedeflerden ilki (liste son tarihe göre sıralı → en
 * yakın hedef) mürekkep öne çıkan kart; kalanlar 2 sütunlu ızgara (tek kalan → tam genişlik satır).
 * Tamamlananlar ayrı bölümde yeşil tint kartlar. Boşken lime CTA'lı boş durum kartı.
 */
export function GoalList({ onItemPress, onAddPress }: GoalListProps) {
  const { t } = useTranslation();
  const locale = useAppStore((s) => s.locale);
  const reduceMotion = useReducedMotion();

  const { data: goals = [], isLoading } = useGoals();
  const today = useMemo(() => new Date(), []);

  const { active, completed } = useMemo(() => {
    const all = goals.map((g) => computeGoalProgress(g, today));
    return { active: all.filter((p) => !p.isCompleted), completed: all.filter((p) => p.isCompleted) };
  }, [goals, today]);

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

  const [feature, ...rest] = active;

  const renderCollection = (items: GoalProgress[]) => {
    if (items.length === 1) {
      const p = items[0];
      return <GoalCard progress={p} locale={locale} onPress={() => onItemPress(p.goal)} />;
    }
    const rows: GoalProgress[][] = [];
    for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
    return (
      <View style={styles.grid}>
        {rows.map((pair) => (
          <View key={pair[0].goal.id} style={styles.gridRow}>
            {pair.map((p) => (
              <GoalCard
                key={p.goal.id}
                variant="tile"
                progress={p}
                locale={locale}
                onPress={() => onItemPress(p.goal)}
              />
            ))}
            {pair.length === 1 ? <View style={styles.flex} /> : null}
          </View>
        ))}
      </View>
    );
  };

  return (
    <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)} style={styles.sections}>
      {feature ? (
        <View style={styles.section}>
          <SectionTitle
            title={t('goals.list.activeTitle', { defaultValue: 'Hedeflerin' })}
            meta={String(active.length)}
          />
          <GoalCard
            variant="feature"
            progress={feature}
            locale={locale}
            onPress={() => onItemPress(feature.goal)}
          />
          {rest.length > 0 ? renderCollection(rest) : null}
        </View>
      ) : null}

      {completed.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle
            title={t('goals.list.completedTitle', { defaultValue: 'Tamamlananlar' })}
            meta={String(completed.length)}
          />
          {renderCollection(completed)}
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Hiç hedef yokken: davetkâr kart, lime "+" karosu ve lime CTA hap. Tüm kart dokunulabilir. */
function GoalsEmptyState({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const halo = getTone('neutral', resolved === 'dark');

  return (
    <View style={styles.section}>
      <SectionTitle title={t('goals.list.activeTitle', { defaultValue: 'Hedeflerin' })} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('goals.newGoalCta')}
        onPress={onPress}
        style={({ pressed }) => [
          styles.empty,
          { backgroundColor: colors.surfaceContainerLowest },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.emptyHalo, { backgroundColor: halo.bg }]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.accent }]}>
            <Icon name="target" size={28} color={colors.onAccent} strokeWidth={2.2} />
          </View>
        </View>
        <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>{t('goals.empty')}</Text>
        <Text variant="labelMd" color="onSurfaceVariant" style={styles.emptyBody}>
          {t('goals.emptyHint')}
        </Text>
        <View style={[styles.emptyCta, { backgroundColor: colors.accent }]}>
          <Icon name="plus" size={18} color={colors.onAccent} strokeWidth={2.6} />
          <Text style={[styles.emptyCtaText, { color: colors.onAccent }]} numberOfLines={1}>
            {t('goals.newGoalCta')}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  sections: { gap: 26 },
  section: { gap: spacing.md },
  grid: { gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 30,
    paddingBottom: 22,
    paddingHorizontal: 22,
    borderRadius: 26,
  },
  emptyHalo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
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
