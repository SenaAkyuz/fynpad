import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  InkHeadline,
  InkPinShell,
  InkTextButton,
  useInkCompact,
} from '@/components/screens/InkPinShell';
import { PinDots } from '@/components/ui/PinDots';
import { PinKeypad, usePinKeySize } from '@/components/ui/PinKeypad';
import { Text } from '@/components/ui/Text';
import { useProfile } from '@/hooks/useProfile';
import { signOut } from '@/lib/auth';
import { authenticate, canUseBiometric, getBiometricKind } from '@/lib/biometric';
import {
  clearLockoutState,
  clearLocalSecurityForUser,
  readLockoutState,
  registerFailedAttempt,
} from '@/lib/lockSecurity';
import { PIN_LENGTH, verifyPin } from '@/lib/pin';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLockStore } from '@/stores/useLockStore';
import { useTheme } from '@/theme/useTheme';
import { useOverlayStatusBar } from '@/hooks/useScreenStatusBar';
import { appAlert } from '@/lib/appAlert';

const RESET_DELAY_MS = 900;

/**
 * Kilit ekranı — route DEĞİL, root layout içinden tam ekran overlay olarak render edilir.
 * PIN veya (etkinse) biyometrik ile açılır. 5 yanlış denemede 30 sn kilitleme.
 */
export function LockScreen() {
  useOverlayStatusBar('light');
  const { t } = useTranslation();
  const { colors } = useTheme();
  const compact = useInkCompact();
  const { data: profile } = useProfile();

  const unlock = useLockStore((s) => s.unlock);
  const resetLockState = useLockStore((s) => s.resetLockState);
  const biometricEnabled = useLockStore((s) => s.biometricEnabled);
  const lockUserId = useLockStore((s) => s.userId);

  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioKind, setBioKind] = useState<'face' | 'fingerprint'>('face');

  const verifying = useRef(false);

  const locked = lockoutUntil !== null;
  // `locked` DAHİL DEĞİL: lockout sırasında biyometri erişilebilir kalır (bkz. tryBiometric).
  const showBiometric = biometricEnabled && bioAvailable;

  /**
   * POLİTİKA: brute-force lockout PIN keypad'ini kapatır ama BİYOMETRİYİ KAPATMAZ.
   * Gerekçe: lockout kör PIN denemesine karşıdır; biyometri zaten sistem tarafından
   * kendi deneme limitine sahiptir ve cihaz sahibinin meşru erişimini gereksiz yere
   * 30 sn engellemek kullanıcıyı cezalandırır.
   */
  const tryBiometric = useCallback(async () => {
    if (!biometricEnabled) {
      return;
    }
    const ok = await canUseBiometric();
    if (!ok) {
      return;
    }
    const result = await authenticate(t('lock.biometricPrompt'), t('lock.forgotPinCancel'));
    if (result.success) {
      // Biyometri de meşru bir başarılı doğrulamadır → lockout sayacını sıfırla.
      if (lockUserId) {
        await clearLockoutState(lockUserId);
      }
      setLockoutUntil(null);
      unlock();
    }
  }, [biometricEnabled, t, unlock, lockUserId]);

  // Mount: biyometrik destek kontrolü + etkinse otomatik prompt.
  useEffect(() => {
    let active = true;
    void canUseBiometric().then((ok) => {
      if (active) {
        setBioAvailable(ok);
      }
    });
    void tryBiometric();
    return () => {
      active = false;
    };
    // tryBiometric yalnızca mount'ta çalışmalı; bağımlılık dışı bırakıldı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Biyometrik tuş ikonu: parmak izi cihazlarda parmak izi, aksi halde yüz.
  useEffect(() => {
    let active = true;
    void getBiometricKind()
      .then((kind) => {
        if (active && kind === 'fingerprint') {
          setBioKind('fingerprint');
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // 6 hane dolunca doğrula.
  useEffect(() => {
    if (entered.length !== PIN_LENGTH || verifying.current) {
      return;
    }
    verifying.current = true;
    let cancelled = false;
    void (async () => {
      const ok = await verifyPin(entered);
      if (cancelled) {
        return;
      }
      if (ok) {
        // Başarılı giriş → kalıcı deneme sayacı sıfırlanır.
        if (lockUserId) {
          void clearLockoutState(lockUserId);
        }
        unlock();
        verifying.current = false;
        return;
      }
      setError(true);
      // Sayaç KALICI: force-stop ile lockout sıfırlanamasın (bkz. lib/lockSecurity.ts).
      if (lockUserId) {
        const next = await registerFailedAttempt(lockUserId);
        if (next.lockoutUntil !== null) {
          setLockoutUntil(next.lockoutUntil);
        }
      }
      setTimeout(() => {
        setEntered('');
        setError(false);
        verifying.current = false;
      }, RESET_DELAY_MS);
    })();
    return () => {
      cancelled = true;
    };
  }, [entered, unlock, lockUserId]);

  // Açılışta kayıtlı lockout'u geri yükle — uygulama force-stop edilse bile
  // kalan süre devam eder (eskiden yalnızca component state'indeydi, restart sıfırlıyordu).
  useEffect(() => {
    if (!lockUserId) return;
    let active = true;
    void readLockoutState(lockUserId).then((state) => {
      if (active && state.lockoutUntil !== null) {
        setLockoutUntil(state.lockoutUntil);
      }
    });
    return () => {
      active = false;
    };
  }, [lockUserId]);

  // Lockout geri sayım.
  useEffect(() => {
    if (lockoutUntil === null) {
      return;
    }
    const tick = () => {
      const ms = lockoutUntil - Date.now();
      if (ms <= 0) {
        setLockoutUntil(null);
        setRemaining(0);
        setEntered('');
        // Süre doldu → kalıcı sayacı da temizle, sonraki 5 deneme sıfırdan başlasın.
        if (lockUserId) {
          void clearLockoutState(lockUserId);
        }
      } else {
        setRemaining(Math.ceil(ms / 1000));
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [lockoutUntil, lockUserId]);

  const handleDigit = (d: string) => {
    if (locked || verifying.current) {
      return;
    }
    setError(false);
    setEntered((prev) => (prev.length >= PIN_LENGTH ? prev : prev + d));
  };

  const handleDelete = () => {
    if (locked || verifying.current) {
      return;
    }
    setError(false);
    setEntered((prev) => prev.slice(0, -1));
  };

  const handleForgotPin = () => {
    appAlert(t('lock.forgotPinConfirmTitle'), t('lock.forgotPinConfirmMessage'), [
      { text: t('lock.forgotPinCancel'), style: 'cancel' },
      {
        text: t('lock.forgotPinConfirmAction'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            // SIRA KRİTİK: userId'yi oturum KAPANMADAN önce yakala. Eskiden önce signOut
            // çağrılıyor, sonra clearPin() aktif kullanıcıyı auth store'dan okumaya
            // çalışıyordu — oturum bittiği için null dönüp SESSİZCE hiçbir şey silmiyordu
            // ve kullanıcının PIN'i cihazda kalıyordu.
            const userId = useAuthStore.getState().session?.user?.id ?? null;

            if (userId) {
              try {
                // Önce YEREL güvenlik kayıtları: PIN (v1+v2), kilit, biyometri, lockout.
                await clearLocalSecurityForUser(userId);
              } catch {
                // Yerel temizlik başarısız → kullanıcıyı güvenli tarafta bilgilendir,
                // ama oturumu yine de kapat (aksi halde kilitli ekranda mahsur kalır).
                appAlert(t('lock.forgotPinFailedTitle'), t('lock.forgotPinFailedMessage'));
              }
            }

            // Yerel temizlik bittikten SONRA oturumu kapat + query cache temizliği.
            await signOut();

            // Bellek içi kilit durumunu da sıfırla (store setter'ları artık async ve
            // userId gerektiriyor; oturum kapandığı için doğrudan reset kullanılır).
            resetLockState();
            unlock();
            // session null → root layout auth guard Welcome'a yönlendirir.
          })();
        },
      },
    ]);
  };

  // Selamlama: profil önbelleğindeki ad (dashboard zaten aynı sorguyu kullanıyor); yoksa "kilitli".
  const firstName = profile?.fullName?.trim().split(/\s+/)[0] ?? '';
  const initial = (firstName[0] ?? '').toUpperCase();

  // Alt satır: lockout geri sayımı (kırmızı) > biyometrik ipucu > "PIN'ini gir".
  const subtitle = locked
    ? t('lock.tooManyAttempts', { seconds: remaining })
    : biometricEnabled
      ? t('lock.subtitleBiometric')
      : t('lock.subtitle');

  const keySize = usePinKeySize();

  return (
    <InkPinShell
      absolute
      topRight={
        initial ? (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.avatar, { backgroundColor: colors.accent }]}
          >
            <Text allowFontScaling={false} style={[styles.initial, { color: colors.onAccent }]}>
              {initial}
            </Text>
          </View>
        ) : null
      }
    >
      <View style={{ marginTop: compact ? 22 : 40 }}>
        <InkHeadline
          title={
            firstName
              ? t('lock.welcomeBack', { defaultValue: 'Tekrar hoş geldin,' })
              : t('lock.lockedTitle', { defaultValue: 'MoneyPad kilitli' })
          }
          accent={firstName || undefined}
          subtitle={subtitle}
          subtitleTone={locked ? 'error' : 'muted'}
        />
      </View>

      <View style={[styles.spacer, { minHeight: compact ? 20 : 32 }]} />

      <View style={styles.dotsWrap}>
        <PinDots
          length={PIN_LENGTH}
          current={entered.length}
          error={error}
          tone="dark"
          size={compact ? 14 : 16}
        />
        <View style={[styles.errorSlot, { marginTop: compact ? 10 : 14 }]}>
          {error && !locked ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.errorText, { color: colors.onHeroNegative }]}
            >
              {t('lock.wrongPin')}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={{ height: compact ? 12 : Math.round(keySize * 0.3) }} />

      <PinKeypad
        tone="dark"
        keySize={keySize}
        onDigit={handleDigit}
        onDelete={handleDelete}
        onBiometric={showBiometric ? () => void tryBiometric() : undefined}
        biometricKind={bioKind}
        disabled={locked}
        deleteLabel={t('common.delete')}
        biometricLabel={t('lock.biometricButtonLabel')}
      />

      {/* Buton artık 44pt yüksek; üst boşluk farkı kadar azaltıldı, dikey denge aynı. */}
      <View style={{ marginTop: compact ? 4 : 10 }}>
        <InkTextButton label={t('lock.forgotPin')} onPress={handleForgotPin} />
      </View>
    </InkPinShell>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 20,
  },
  spacer: {
    flex: 1,
  },
  dotsWrap: {
    alignItems: 'center',
  },
  errorSlot: {
    minHeight: 20,
    justifyContent: 'center',
  },
  errorText: {
    textAlign: 'center',
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 14,
    lineHeight: 20,
  },
});
