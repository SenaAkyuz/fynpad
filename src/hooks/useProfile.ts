import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { updateProfile, type ProfilePatch } from '@/lib/profile';
import { isSupportedCurrency } from '@/lib/currencies';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Currency } from '@/types';
import type { Locale } from '@/stores/useAppStore';

export type Profile = {
  id: string;
  email: string;
  fullName: string | null;
  /** Eski sürümlerle paylaşılan varsayılan (TRY/USD/EUR). */
  defaultCurrency: Currency;
  /** Ana para birimi (0022). Sütun yoksa/boşsa null → useMainCurrency() düşer. */
  mainCurrency: Currency | null;
  /** Profil oluşturulma zamanı (ISO); yeni kullanıcıya bölge önerisi için. */
  createdAt: string | null;
  locale: Locale;
};

type ProfileRow = {
  id: string;
  email: string;
  full_name: string | null;
  default_currency: Currency;
  main_currency?: string | null;
  created_at?: string | null;
  locale: Locale;
};

function rowToProfile(r: ProfileRow): Profile {
  return {
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    defaultCurrency: r.default_currency,
    mainCurrency: r.main_currency && isSupportedCurrency(r.main_currency) ? r.main_currency : null,
    createdAt: r.created_at ?? null,
    locale: r.locale,
  };
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    // '*': main_currency (0022) henüz uygulanmamış sunucuda da sorgu bozulmaz.
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data ? rowToProfile(data as ProfileRow) : null;
}

export function useProfile() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: () => fetchProfile(userId as string),
    enabled: !!userId,
  });
}

/**
 * Profil güncelleme. Çağıran taraf yalnızca `patch` verir; `ownerUserId` burada
 * eklenir, böylece offline'da persist edilen payload sahibini taşır ve restart
 * sonrası başka bir kullanıcının oturumunda çalıştırılamaz (bkz. lib/profile.ts).
 */
export function useUpdateProfile() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  return useMutation({
    mutationKey: ['updateProfile'],
    mutationFn: (patch: ProfilePatch) =>
      updateProfile({ ownerUserId: userId as string, patch }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['profile', userId] });
    },
  });
}
