import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBannerDock } from '@/components/ads/AdBanner';
import { GoalList } from '@/components/goals/GoalList';
import { NewGoalCTACard } from '@/components/goals/NewGoalCTACard';
import { SavingsInsightsSection } from '@/components/goals/SavingsInsightsSection';
import { TotalGoalProgressCard } from '@/components/goals/TotalGoalProgressCard';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { spacing } from '@/theme/tokens';
import type { Goal } from '@/types';

/** Yüzen alt menü (CustomTabBar) + sabit banner (AdBannerDock, ~60pt) için içerik altı payı. */
const TAB_BAR_CLEARANCE = 96;
const BANNER_CLEARANCE = 64;

/**
 * Finansal Hedefler (Part 14, Design B / Goals.dc.html). Büyük başlık → mürekkep toplam birikim
 * kartı (aylık birikim hedefi durumu gömülü) → kesik kenarlı "Yeni hedef" CTA → hedef kartları →
 * birikim önerileri. Ekleme CTA ya da boş liste kartı ile → goal-edit.
 */
export default function GoalsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const openCreate = () => router.push('/goal-edit');
  const openEdit = (goal: Goal) => router.push(`/goal-edit?id=${goal.id}`);

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={{
          paddingBottom: insets.bottom + TAB_BAR_CLEARANCE + BANNER_CLEARANCE,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader back={false} title={t('goals.title')} subtitle={t('goals.subtitle')} />

        <View style={styles.content}>
          <TotalGoalProgressCard includeMonthlySavings />
          <NewGoalCTACard onPress={openCreate} />

          <GoalList onItemPress={openEdit} onAddPress={openCreate} />

          <SavingsInsightsSection />
        </View>
      </ScrollView>

      {/* Banner: tab bar'ın üstünde sabit (scroll dışında). */}
      <AdBannerDock />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: 14,
  },
});
