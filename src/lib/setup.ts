import { isFreshProfile } from '@/hooks/useMainCurrency';
import { storage } from '@/lib/storage';

/** Kullanıcıya özel "kurulum gösterildi" anahtarı (hesaplar arası sızmasın). */
const setupKey = (userId: string) => `setup.done.${userId}`;

export async function isSetupDone(userId: string): Promise<boolean> {
  return (await storage.getItem(setupKey(userId))) === '1';
}

export async function markSetupDone(userId: string): Promise<void> {
  await storage.setItem(setupKey(userId), '1');
}

/**
 * İlk kurulum yalnız gerçekten yeni kullanıcıya, bir kez önerilir:
 *  - profil son 24 saatte oluşturuldu (eski kullanıcılar hiçbir zaman görmez),
 *  - henüz hiç işlemi yok,
 *  - bu cihazda daha önce gösterilmedi / atlanmadı.
 */
export function shouldOfferSetup(p: {
  profileCreatedAt: string | null | undefined;
  transactionCount: number;
  alreadyDone: boolean;
  now?: number;
}): boolean {
  if (p.alreadyDone) return false;
  if (p.transactionCount > 0) return false;
  return isFreshProfile(p.profileCreatedAt, p.now);
}
