import { PREMIUM_ENTITLEMENT, type ServerEntitlement } from '@/lib/premium';
import { supabase } from '@/lib/supabase';

/**
 * Kullanıcının sunucudaki Premium kaydını okur (RLS: yalnızca kendi satırı). Hata/çevrimdışı/
 * kayıt yok → null; karar yine RevenueCat SDK önbelleğine kalır.
 */
export async function fetchServerEntitlement(userId: string): Promise<ServerEntitlement | null> {
  try {
    const { data, error } = await supabase
      .from('user_entitlements')
      .select('is_active, expires_at')
      .eq('user_id', userId)
      .eq('entitlement', PREMIUM_ENTITLEMENT)
      .maybeSingle();
    if (error || !data) return null;
    const expires = data.expires_at ? Date.parse(data.expires_at as string) : null;
    return {
      userId,
      active: data.is_active === true,
      expiresAt: expires != null && Number.isFinite(expires) ? expires : null,
    };
  } catch {
    return null;
  }
}
