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
      .select('is_active, expires_at, last_event_at')
      .eq('user_id', userId)
      .eq('entitlement', PREMIUM_ENTITLEMENT)
      .maybeSingle();
    if (error || !data) return null;
    const ms = (v: unknown) => {
      const n = typeof v === 'string' ? Date.parse(v) : NaN;
      return Number.isFinite(n) ? n : null;
    };
    return {
      userId,
      active: data.is_active === true,
      expiresAt: ms(data.expires_at),
      eventAt: ms(data.last_event_at),
    };
  } catch {
    return null;
  }
}
