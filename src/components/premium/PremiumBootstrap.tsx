import { useEffect } from 'react';
import { AppState } from 'react-native';

import { refreshPurchases, startPurchases, stopPurchases } from '@/lib/purchases';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePremiumStore } from '@/stores/usePremiumStore';

/**
 * Abonelik durumunu oturuma bağlar: giriş → önbellekten anında Premium durumu, ardından
 * RevenueCat (appUserID = Supabase kullanıcı kimliği); çıkış → durum sıfırlanır.
 * Uygulama öne gelince durum yenilenir (başka cihazda iptal/yenileme olabilir).
 */
export function PremiumBootstrap() {
  const userId = useAuthStore((s) => s.session?.user?.id ?? null);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      void stopPurchases();
      return;
    }
    void (async () => {
      await usePremiumStore.getState().hydrate(userId);
      if (!cancelled) await startPurchases(userId);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshPurchases();
    });
    return () => sub.remove();
  }, []);

  return null;
}
