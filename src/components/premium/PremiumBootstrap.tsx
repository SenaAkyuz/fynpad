import { useEffect } from 'react';
import { AppState } from 'react-native';

import { refreshPurchases, startPurchases, stopPurchases } from '@/lib/purchases';
import { fetchServerEntitlement } from '@/lib/serverEntitlement';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePremiumStore } from '@/stores/usePremiumStore';

/**
 * Abonelik durumunu oturuma bağlar: giriş → önbellekten anında Premium durumu, ardından
 * RevenueCat (appUserID = Supabase kullanıcı kimliği); çıkış → durum sıfırlanır.
 * Uygulama öne gelince durum yenilenir (başka cihazda iptal/yenileme olabilir). Sunucudaki
 * webhook kaydı (user_entitlements) da okunur; yalnızca ek güvencedir, SDK kararını kapatmaz.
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
      if (cancelled) return;
      await startPurchases(userId);
      if (!cancelled) usePremiumStore.getState().setServer(await fetchServerEntitlement(userId));
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      void refreshPurchases();
      const uid = usePremiumStore.getState().userId;
      if (uid) {
        void fetchServerEntitlement(uid).then((e) => usePremiumStore.getState().setServer(e));
      }
    });
    return () => sub.remove();
  }, []);

  return null;
}
