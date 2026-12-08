import { useIsMutating } from '@tanstack/react-query';
import * as Localization from 'expo-localization';
import { useEffect } from 'react';

import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { regionCurrency } from '@/lib/currencies';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Currency } from '@/types';

/**
 * Ana para birimi: kullanıcının TEK para birimi tercihi (Ayarlar). Yeni kayıtların varsayılanı ve
 * toplamların gösterildiği para birimi. Kayıtların kendi para birimini/tutarını hiçbir zaman
 * değiştirmez.
 *
 * Öncelik: cihazdaki seçim → sunucudaki main_currency (0022) → eski default_currency → TRY.
 */
export function resolveMainCurrency(p: {
  local: Currency | null | undefined;
  server: Currency | null | undefined;
  legacy: Currency | null | undefined;
}): Currency {
  return p.local ?? p.server ?? p.legacy ?? 'TRY';
}

export function useMainCurrency(): Currency {
  const { data: profile } = useProfile();
  const uid = useAuthStore((s) => s.user?.id ?? null);
  const local = useAppStore((s) => (s.mainCurrencyUserId === uid ? s.mainCurrency : null));
  return resolveMainCurrency({
    local,
    server: profile?.mainCurrency,
    legacy: profile?.defaultCurrency,
  });
}

/** Ayarlar: ana para birimini değiştirir (cihaz + sunucu; çevrimdışıysa kuyruğa alınır). */
export function useSetMainCurrency() {
  const update = useUpdateProfile();
  const setLocal = useAppStore((s) => s.setMainCurrencyLocal);
  return (currency: Currency) => {
    void setLocal(currency);
    update.mutate({ mainCurrency: currency });
  };
}

/** Yeni hesap mı (bölge önerisi yalnızca ilk kurulumda uygulanır)? */
export function isFreshProfile(createdAt: string | null | undefined, now = Date.now()): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && now - t < 24 * 60 * 60 * 1000;
}

/**
 * Oturum başında ana para birimini hazırlar:
 *  - Sunucuda main_currency varsa cihaz kopyası ona eşitlenir (başka cihazdaki değişiklik).
 *  - Hiç seçim yoksa: yeni hesapta cihaz bölgesinin para birimi önerilir (Ayarlar'dan değişir);
 *    mevcut kullanıcıda eski default_currency aynen korunur.
 */
export function MainCurrencyBootstrap() {
  const { data: profile } = useProfile();
  const uid = useAuthStore((s) => s.user?.id ?? null);
  const mainUser = useAppStore((s) => s.mainCurrencyUserId);
  const local = useAppStore((s) => s.mainCurrency);
  const setLocal = useAppStore((s) => s.setMainCurrencyLocal);
  const update = useUpdateProfile();
  const pending = useIsMutating({ mutationKey: ['updateProfile'] }) > 0;

  useEffect(() => {
    if (!profile || !uid || mainUser !== uid || pending) return;
    if (profile.mainCurrency) {
      if (local !== profile.mainCurrency) void setLocal(profile.mainCurrency);
      return;
    }
    if (local) return;
    const region = regionCurrency(Localization.getLocales()[0]?.currencyCode);
    const pick =
      isFreshProfile(profile.createdAt) && region ? region : profile.defaultCurrency;
    void setLocal(pick);
    if (pick !== profile.defaultCurrency) update.mutate({ mainCurrency: pick });
    // update kimliği her render'da değişir; tetikleyici değildir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, uid, mainUser, local, pending, setLocal]);

  return null;
}
