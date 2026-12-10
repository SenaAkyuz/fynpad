import { assertOwner } from '@/lib/mutationOwner';
import { isLegacyCurrency } from '@/lib/currencies';
import { supabase } from '@/lib/supabase';
import type { Currency } from '@/types';
import type { Locale } from '@/stores/useAppStore';

/**
 * Profil güncelleme servisi.
 *
 * Neden hook'un içinde değil: offline'da paused olan mutation'lar AsyncStorage'a yazılır,
 * fakat `mutationFn` serialize EDİLEMEZ. Uygulama yeniden başlatıldığında fonksiyon
 * kaybolduğu için mutation resume edilemez — `offlineMutations.ts` her mutationKey için
 * fn'i yeniden kaydeder. `['updateProfile']` bu kayıt listesinde yoktu, dolayısıyla
 * çevrimdışı yapılan profil değişikliği restart sonrası sessizce kayboluyordu.
 * Fonksiyonun test edilebilir ve hook'tan bağımsız olması için buraya taşındı.
 */
export type ProfilePatch = Partial<{
  fullName: string;
  defaultCurrency: Currency;
  /** Ana para birimi: TRY/USD/EUR ise eski sürümler için default_currency de yazılır. */
  mainCurrency: Currency;
  locale: Locale;
}>;

/**
 * Persist edilen mutation payload'ı. `ownerUserId` ZORUNLU: bekleyen bir mutation
 * restore edildiğinde onu ÜRETEN kullanıcının hâlâ aktif oturum olduğunu doğrulamak
 * için kullanılır (bkz. assertOwner).
 */
export type UpdateProfileInput = {
  ownerUserId: string;
  patch: ProfilePatch;
};

/**
 * Sahiplik kontrolü artık TÜM mutation'lar için ortak (bkz. lib/mutationOwner.ts) —
 * profil, bu deseni ilk uygulayan yerdi. Geriye dönük uyumluluk için buradan da export edilir.
 */
export { assertOwner };

export async function updateProfile(input: UpdateProfileInput): Promise<void> {
  await assertOwner(input.ownerUserId);

  const dbPatch: Record<string, unknown> = {};
  if (input.patch.fullName !== undefined) dbPatch.full_name = input.patch.fullName;
  if (input.patch.defaultCurrency !== undefined) {
    dbPatch.default_currency = input.patch.defaultCurrency;
  }
  if (input.patch.locale !== undefined) dbPatch.locale = input.patch.locale;
  const main = input.patch.mainCurrency;
  if (main !== undefined) {
    dbPatch.main_currency = main;
    if (isLegacyCurrency(main)) dbPatch.default_currency = main;
  }

  // Hiç alan yoksa gereksiz DB çağrısı yapma.
  if (Object.keys(dbPatch).length === 0) return;

  const { error } = await supabase.from('profiles').update(dbPatch).eq('id', input.ownerUserId);
  if (!error) return;
  // 0022 henüz uygulanmamış sunucu: main_currency sütunu yok. Ana para birimi cihazda kalır;
  // eski sütunla uyumlu kısım yine yazılır.
  if (main !== undefined && isMissingColumn(error)) {
    delete dbPatch.main_currency;
    if (Object.keys(dbPatch).length === 0) return;
    const retry = await supabase.from('profiles').update(dbPatch).eq('id', input.ownerUserId);
    if (retry.error) throw retry.error;
    return;
  }
  throw error;
}

export function isMissingColumn(error: { code?: string; message?: string }): boolean {
  return (
    error.code === 'PGRST204' || error.code === '42703' || /main_currency/.test(error.message ?? '')
  );
}
