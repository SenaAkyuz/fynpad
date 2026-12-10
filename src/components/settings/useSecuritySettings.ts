import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { authenticate, canUseBiometric, getBiometricKind } from '@/lib/biometric';
import { clearLocalSecurityForUser } from '@/lib/lockSecurity';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLockStore } from '@/stores/useLockStore';
import { useRouter } from '@/lib/navigation';
import { appAlert } from '@/lib/appAlert';

/**
 * Ayarlar → güvenlik mantığı (hero "Kilit" karosu ve Güvenlik bölümü aynı akışı paylaşır).
 *
 * İki ayrı kavram:
 * - HESAP ŞİFRESİ: MoneyPad hesabına e-postayla girişte kullanılır (Google kullanıcısı da
 *   oluşturabilir, e-posta koduyla sıfırlanır). Bu hook'un konusu değil.
 * - UYGULAMA KİLİDİ (PIN): yalnızca bu telefonda, çevrimdışı çalışan 6 haneli yerel kod.
 *   Biyometri (Face ID / parmak izi) PIN'in kısayoludur → PIN olmadan açılamaz.
 */
export function useSecuritySettings() {
  const { t } = useTranslation();
  const router = useRouter();

  const lockEnabled = useLockStore((s) => s.lockEnabled);
  const biometricEnabled = useLockStore((s) => s.biometricEnabled);
  const setLockEnabled = useLockStore((s) => s.setLockEnabled);
  const setBiometricEnabled = useLockStore((s) => s.setBiometricEnabled);

  const [bioAvailable, setBioAvailable] = useState(false);
  // iOS'ta yüz tanıma → "Face ID" (Apple'ın adı); diğerlerinde genel etiket.
  const [bioKind, setBioKind] = useState<'face' | 'other'>('other');
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    void getBiometricKind().then((k) => {
      if (active) setBioKind(k === 'face' ? 'face' : 'other');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void canUseBiometric().then((ok) => {
      if (active) {
        setBioAvailable(ok);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const bioLabel =
    bioKind === 'face'
      ? 'Face ID'
      : t('settings.biometricFallbackLabel', { defaultValue: 'Parmak izi / yüz' });

  const onToggleLock = (next: boolean) => {
    if (next) {
      router.push('/pin-setup');
      return;
    }
    appAlert(t('settings.lockDisableConfirmTitle'), t('settings.lockDisableConfirmMessage'), [
      { text: t('settings.lockDisableCancel'), style: 'cancel' },
      {
        text: t('settings.lockDisableConfirmAction'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              // Kilidi kapatmak = tüm yerel güvenlik kayıtlarını silmek. Tek helper
              // kullanılır ki üç akış (buradaki, PIN'i unuttum, hesap silme) ayrışmasın.
              const userId = useAuthStore.getState().session?.user?.id ?? null;
              if (userId) {
                await clearLocalSecurityForUser(userId);
              }
              await setLockEnabled(false);
              await setBiometricEnabled(false);
            } catch {
              // Kalıcılaştırılamadıysa UI'da "kapalı" GÖSTERME — kilit hâlâ aktif olabilir.
              appAlert(t('settings.lockSaveFailedTitle'), t('settings.lockSaveFailedMessage'));
            }
          })();
        },
      },
    ]);
  };

  const onChangePin = () => {
    router.push({ pathname: '/pin-setup', params: { mode: 'change' } });
  };

  const onToggleBiometric = (next: boolean) => {
    // Biyometri PIN'in kısayolu: kilit kapalıyken önce PIN kurulur, ardından pin-setup
    // (`then=biometric`) biyometri onayını isteyip açar.
    if (!lockEnabled) {
      appAlert(
        t('settings.biometricNeedsPinTitle', {
          name: bioLabel,
          defaultValue: '{{name}} için önce PIN gerekir',
        }),
        t('settings.biometricNeedsPinMessage', {
          name: bioLabel,
          defaultValue: "{{name}} çalışmadığında uygulama PIN'ini sorar.",
        }),
        [
          { text: t('settings.lockDisableCancel'), style: 'cancel' },
          {
            text: t('settings.createPin', { defaultValue: 'PIN oluştur' }),
            onPress: () => router.push({ pathname: '/pin-setup', params: { then: 'biometric' } }),
          },
        ]
      );
      return;
    }
    void (async () => {
      if (!next) {
        try {
          await setBiometricEnabled(false);
        } catch {
          appAlert(t('settings.lockSaveFailedTitle'), t('settings.lockSaveFailedMessage'));
        }
        return;
      }
      const result = await authenticate(t('lock.biometricPrompt'), t('settings.lockDisableCancel'));
      if (!result.success) {
        // Kullanıcı iptali sessiz; gerçek başarısızlıkta bilgilendir.
        if (result.failure === 'unavailable') {
          appAlert(t('settings.biometricUnavailableTitle'), t('settings.biometricUnavailable'));
        } else if (result.failure === 'lockout') {
          appAlert(t('settings.biometricUnavailableTitle'), t('settings.biometricLockedOut'));
        }
        return;
      }
      try {
        await setBiometricEnabled(true);
      } catch {
        appAlert(t('settings.lockSaveFailedTitle'), t('settings.lockSaveFailedMessage'));
      }
    })();
  };

  // Yalnızca anahtar kullanılamıyorsa nedenini söyler; çalışır durumda açıklama yok (metin minimalizmi).
  const biometricHint = useMemo(() => {
    // Class 2 (weak) biyometri kabul edildiği için "yeterince güvenli değil" durumu YOK;
    // anahtar yalnızca cihazda gerçekten biyometri kurulu değilse pasif kalır.
    if (!bioAvailable) return t('settings.biometricUnavailable');
    if (!lockEnabled) return t('settings.biometricRequiresLock');
    return undefined;
  }, [bioAvailable, lockEnabled, t]);

  return {
    lockEnabled,
    biometricEnabled: lockEnabled && biometricEnabled,
    bioAvailable,
    bioLabel,
    biometricHint,
    onToggleLock,
    onToggleBiometric,
    onChangePin,
  };
}
