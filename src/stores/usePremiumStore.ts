import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import {
  isPremiumActive,
  isServerPremiumActive,
  type PremiumSnapshot,
  type ServerEntitlement,
} from '@/lib/premium';

const key = (userId: string) => `moneypad.premium.${userId}`;

export type PremiumState = {
  /** Oturumdaki kullanıcı. */
  userId: string | null;
  snapshot: PremiumSnapshot | null;
  /** Sunucudaki (webhook) yetki kaydı; yalnızca ek güvence (bkz. isServerPremiumActive). */
  server: ServerEntitlement | null;
  /** Mağaza/RevenueCat bu derlemede kullanılabilir mi (anahtar + yerel modül). */
  storeAvailable: boolean;
  /** İlk önbellek okuması bitti mi. */
  hydrated: boolean;
  hydrate: (userId: string | null) => Promise<void>;
  setSnapshot: (s: PremiumSnapshot) => Promise<void>;
  setStoreAvailable: (v: boolean) => void;
  setServer: (e: ServerEntitlement | null) => void;
  reset: () => void;
};

export const usePremiumStore = create<PremiumState>()((set, get) => ({
  userId: null,
  snapshot: null,
  server: null,
  storeAvailable: false,
  hydrated: false,
  hydrate: async (userId) => {
    if (!userId) {
      set({ userId: null, snapshot: null, server: null, hydrated: true });
      return;
    }
    set({ userId, server: null, hydrated: false });
    let snapshot: PremiumSnapshot | null = null;
    try {
      const raw = await AsyncStorage.getItem(key(userId));
      snapshot = raw ? (JSON.parse(raw) as PremiumSnapshot) : null;
    } catch {
      snapshot = null;
    }
    // Bu arada kullanıcı değiştiyse eski okumayı yazma.
    if (get().userId !== userId) return;
    set({
      snapshot: snapshot?.userId === userId ? snapshot : null,
      hydrated: true,
    });
  },
  setSnapshot: async (s) => {
    if (get().userId !== s.userId) return;
    set({ snapshot: s });
    try {
      await AsyncStorage.setItem(key(s.userId), JSON.stringify(s));
    } catch {
      // Önbellek yazılamazsa bir sonraki açılışta RevenueCat'ten yeniden okunur.
    }
  },
  setStoreAvailable: (v) => set({ storeAvailable: v }),
  setServer: (e) => {
    if (e && get().userId !== e.userId) return;
    set({ server: e });
  },
  reset: () => set({ userId: null, snapshot: null, server: null, hydrated: true }),
}));

/** React dışı kullanım (reklam, hatırlatıcı, widget): şu an Premium mu? */
export function isPremiumNow(): boolean {
  const { snapshot, server, userId } = usePremiumStore.getState();
  const now = Date.now();
  return isPremiumActive(snapshot, userId, now) || isServerPremiumActive(server, userId, now);
}

/** React: Premium durumu (abonelik değişince yeniden çizer). */
export function useIsPremium(): boolean {
  const snapshot = usePremiumStore((s) => s.snapshot);
  const server = usePremiumStore((s) => s.server);
  const userId = usePremiumStore((s) => s.userId);
  const now = Date.now();
  return isPremiumActive(snapshot, userId, now) || isServerPremiumActive(server, userId, now);
}
