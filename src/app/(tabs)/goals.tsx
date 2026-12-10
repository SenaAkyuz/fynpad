
import { useTabAdBand } from '@/components/ads/AdBanner';
import { GoalList } from '@/components/goals/GoalList';
import { GoalsHero } from '@/components/goals/GoalsHero';
import { SavingsInsightsSection } from '@/components/goals/SavingsInsightsSection';
import { HeroScreen } from '@/components/ui/HeroScreen';
import type { Goal } from '@/types';
import { useRouter } from '@/lib/navigation';

/**
 * Finansal Hedefler (tur 4, ana sayfa dili). Mürekkep hero: toplam birikim + lime yüzde halkası,
 * tamamlanan / aylık birikim karoları ve lime "+" (Yeni hedef). Kâğıt sayfa: hedefler (en yakın
 * hedef mürekkep öne çıkan kart, kalanlar ızgara), tamamlananlar ve yatay birikim önerileri.
 * Ekleme ("+" ya da boş durum kartı) → goal-edit; karta dokunma → goal-edit?id.
 */
export default function GoalsScreen() {
  const router = useRouter();
  const ad = useTabAdBand();

  const openCreate = () => router.push('/goal-edit');
  const openEdit = (goal: Goal) => router.push(`/goal-edit?id=${goal.id}`);

  return (
    <HeroScreen
      hero={<GoalsHero onAdd={openCreate} />}
      bottomPadding={ad.contentPaddingBottom}
      // Reklam bandı: alt menünün üstünde sabit (scroll dışında).
      overlay={ad.band}
    >
      <GoalList onItemPress={openEdit} onAddPress={openCreate} />
      <SavingsInsightsSection />
    </HeroScreen>
  );
}
