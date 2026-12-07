import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/ui/Logo';
import { PinDots } from '@/components/ui/PinDots';
import { PinKeypad } from '@/components/ui/PinKeypad';
import { Text } from '@/components/ui/Text';
import { signOut } from '@/lib/auth';
import { authenticate, canUseBiometric } from '@/lib/biometric';
import {
  clearLockoutState,
  clearLocalSecurityForUser,
  readLockoutState,
  registerFailedAttempt,
} from '@/lib/lockSecurity';
import { PIN_LENGTH, verifyPin } from '@/lib/pin';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLockStore } from '@/stores/useLockStore';
import { darkColors, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const RESET_DELAY_MS = 900;

/**
 * Kilit ekranı — route DEĞİL, root layout içinden tam ekran overlay olarak render edilir.
 * PIN veya (etkinse) biyometrik ile açılır. 5 yanlış denemede 30 sn kilitleme.
 */
export function LockScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 700;

  const unlock = useLockStore((s) => s.unlock);
  const resetLockState = useLockStore((s) => s.resetLockState);
  const biometricEnabled = useLockStore((s) => s.biometricEnabled);
  const lockUserId = useLockStore((s) => s.userId);

  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [bioAvailable, setBioAvailable] = useState(false);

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
    Alert.alert(t('lock.forgotPinConfirmTitle'), t('lock.forgotPinConfirmMessage'), [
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
                Alert.alert(t('lock.forgotPinFailedTitle'), t('lock.forgotPinFailedMessage'));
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

  // Başlık: "PIN'ini gir". Alt satır: lockout geri sayımı veya (biyometri açıksa) biyometrik ipucu.
  const subtitle = locked
    ? t('lock.tooManyAttempts', { seconds: remaining })
    : biometricEnabled
      ? t('lock.subtitleBiometric')
      : null;

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.hero,
          paddingTop: insets.top + (compact ? 28 : 52),
          paddingBottom: insets.bottom + 24,
        },
      ]}
    >
      <StatusBar style="light" />
      <View style={styles.column}>
        <View style={styles.header}>
          <Logo tone="dark" size={20} />
          <Text
            variant="headlineLg"
            style={[styles.title, { color: colors.onHero, marginTop: compact ? 12 : 18 }]}
            accessibilityRole="header"
          >
            {t('lock.subtitle')}
          </Text>
          {subtitle ? (
            <Text
              variant="bodyMd"
              style={[styles.subtitle, { color: locked ? darkColors.error : colors.onHeroVariant }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={[styles.dotsWrap, { marginTop: compact ? 28 : 40 }]}>
          <PinDots length={PIN_LENGTH} current={entered.length} error={error} tone="dark" />
          <View style={styles.errorSlot}>
            {error && !locked ? (
              <Text variant="labelMd" style={[styles.errorText, { color: darkColors.error }]}>
                {t('lock.wrongPin')}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.spacer} />

        <PinKeypad
          tone="dark"
          onDigit={handleDigit}
          onDelete={handleDelete}
          onBiometric={showBiometric ? () => void tryBiometric() : undefined}
          disabled={locked}
          deleteLabel={t('common.delete')}
          biometricLabel={t('lock.biometricButtonLabel')}
        />

        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={handleForgotPin}
          style={[styles.forgotWrap, { marginTop: compact ? 14 : 22 }]}
        >
          <Text variant="bodyMd" style={[styles.forgot, { color: colors.onHeroVariant }]}>
            {t('lock.forgotPin')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: spacing.xl,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    gap: 10,
  },
  title: {
    textAlign: 'center',
    letterSpacing: -0.8,
  },
  subtitle: {
    textAlign: 'center',
  },
  dotsWrap: {
    alignItems: 'center',
  },
  errorSlot: {
    minHeight: 20,
    marginTop: spacing.lg,
    justifyContent: 'center',
  },
  errorText: {
    textAlign: 'center',
  },
  spacer: {
    flex: 1,
    minHeight: spacing.lg,
  },
  forgotWrap: {
    alignSelf: 'center',
  },
  forgot: {
    textAlign: 'center',
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    paddingVertical: spacing.xs,
  },
});
