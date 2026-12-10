import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { withExternalActivity } from '@/lib/externalActivity';

/** Kullanıcı Apple onay sayfasını kapattı: hesap silme durdurulur, hiçbir şey silinmez. */
export class AppleRevokeCancelled extends Error {
  constructor() {
    super('apple_revoke_cancelled');
  }
}

/**
 * Apple ile bağlı hesap silinirken Apple yetkisini iptal eder (App Store 5.1.1(v)).
 * Apple'dan yeni bir yetki kodu alınır, sunucu (apple-revoke) bunu token'a çevirip iptal eder.
 * Yalnızca iOS'ta yapılabilir. Sunucu/ağ hatası silmeyi engellemez; iptal kullanıcıyı ölü bir
 * hesapta bırakmamalı.
 */
export async function revokeAppleIfLinked(providers: readonly string[]): Promise<void> {
  if (Platform.OS !== 'ios' || !providers.includes('apple')) return;
  let code: string | null = null;
  try {
    const available = await AppleAuthentication.isAvailableAsync();
    if (!available) return;
    const credential = await withExternalActivity(() =>
      AppleAuthentication.signInAsync({ requestedScopes: [] })
    );
    code = credential.authorizationCode;
  } catch (error) {
    if ((error as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED') {
      throw new AppleRevokeCancelled();
    }
    return;
  }
  if (!code) return;
  try {
    await supabase.functions.invoke('apple-revoke', { body: { code } });
  } catch (e) {
    if (__DEV__) console.warn('[FynPad/account] apple revoke failed:', e);
  }
}
