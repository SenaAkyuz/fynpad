import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';

import {
  InkButton,
  InkEmblem,
  InkFeatureRows,
  InkHeadline,
  InkPinShell,
  useInkCompact,
} from '@/components/screens/InkPinShell';
import type { IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PinDots } from '@/components/ui/PinDots';
import { PinKeypad, usePinKeySize } from '@/components/ui/PinKeypad';
import { Text } from '@/components/ui/Text';
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { authenticate, canUseBiometric, getBiometricKind } from '@/lib/biometric';
import { PIN_LENGTH, setPin } from '@/lib/pin';
import { useLockStore } from '@/stores/useLockStore';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';
import { appAlert } from '@/lib/appAlert';

type Stage = 'welcome' | 'create' | 'confirm' | 'biometric' | 'done';

/**
 * PIN kurulum akışı — Expo Router route'u. router.push('/pin-setup').
 * Tek ekran içinde stage state machine: welcome → create → confirm → (biometric) → done.
 *
 * Parametreler (Ayarlar ekranı kullanır):
 * - `mode=change`: welcome atlanır, "Yeni PIN belirle" → onay → setPin → geri dönülür.
 *   Kilit zaten açık; lockEnabled/biometricEnabled'a dokunulmaz.
 * - `then=biometric`: PIN kaydedildikten sonra biyometri aşaması GÖSTERİLMEZ; doğrudan sistem
 *   biyometrik promptu açılır, başarılıysa biometricEnabled=true. Başarısızlık sessiz (yalnızca
 *   sistem lockout'unda Ayarlar'daki uyarı). Ardından "Hazır" → kilit açılır → geri dönülür.
 */
export default function PinSetupScreen() {
  useScreenStatusBar('light');
  const { t } = useTranslation();
  const { colors } = useTheme();
  const compact = useInkCompact();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; then?: string }>();
  const changeMode = params.mode === 'change';
  const thenBiometric = !changeMode && params.then === 'biometric';
  // Ayarlar'dan parametreli çağrılar geri döner; varsayılan çağrı bugünkü gibi dashboard'a gider.
  const returnsBack = changeMode || thenBiometric;

  const setLockEnabled = useLockStore((s) => s.setLockEnabled);
  const setBiometricEnabled = useLockStore((s) => s.setBiometricEnabled);

  const [stage, setStage] = useState<Stage>(changeMode ? 'create' : 'welcome');
  const [pin, setPinValue] = useState('');
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);
  const [bioKind, setBioKind] = useState<'face' | 'fingerprint'>('face');
  const [bioAvailable, setBioAvailable] = useState(false);

  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;
  const busy = useRef(false);

  const keySize = usePinKeySize();

  useEffect(() => {
    let active = true;
    // Yalnızca karşılama satırlarının görünümü için (akış kararları aşağıda ayrıca kontrol edilir).
    void canUseBiometric()
      .then((ok) => {
        if (active) setBioAvailable(ok);
      })
      .catch(() => undefined);
    void getBiometricKind()
      .then((kind) => {
        if (active && kind === 'fingerprint') setBioKind('fingerprint');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const goBackOrHome = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/dashboard');
    }
  }, [router]);

  const skipBiometric = useCallback(() => {
    setStage('done');
  }, []);

  // create → 6 hane girince PIN'i sakla, confirm'e geç.
  useEffect(() => {
    if (stage === 'create' && entered.length === PIN_LENGTH) {
      setPinValue(entered);
      setEntered('');
      setStage('confirm');
    }
  }, [stage, entered]);

  // confirm → 6 hane girince eşleştir.
  useEffect(() => {
    if (stage !== 'confirm' || entered.length !== PIN_LENGTH || busy.current) {
      return;
    }
    if (entered !== pin) {
      setError(true);
      const id = setTimeout(() => {
        setError(false);
        setPinValue('');
        setEntered('');
        setStage('create');
      }, 900);
      return () => clearTimeout(id);
    }
    busy.current = true;
    void (async () => {
      try {
        // setPin artık ATOMİK ve yazmayı geri okuyarak DOĞRULAR. Başarısızsa fırlatır →
        // 'done' aşamasına GEÇİLMEZ, kullanıcı "PIN kuruldu" sanmaz.
        await setPin(pin);
      } catch {
        busy.current = false;
        setPinValue('');
        setEntered('');
        setStage('create');
        appAlert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
        return;
      }

      if (changeMode) {
        // PIN değişti; kilit zaten etkin, biyometri tercihi aynen kalır.
        busy.current = false;
        goBackOrHome();
        return;
      }

      if (thenBiometric) {
        // Ayarlar'daki biyometri anahtarından gelindi: aşama göstermeden sistem promptu.
        if (await canUseBiometric()) {
          const result = await authenticate(
            t('lock.biometricPrompt'),
            t('settings.lockDisableCancel')
          );
          if (result.success) {
            try {
              await setBiometricEnabled(true);
            } catch {
              appAlert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
            }
          } else if (result.failure === 'lockout') {
            appAlert(t('settings.biometricUnavailableTitle'), t('settings.biometricLockedOut'));
          }
        }
        busy.current = false;
        setStage('done');
        return;
      }

      const canBio = await canUseBiometric();
      busy.current = false;
      setStage(canBio ? 'biometric' : 'done');
    })();
  }, [stage, entered, pin, t, changeMode, thenBiometric, goBackOrHome, setBiometricEnabled]);

  // Android donanım geri tuşu.
  useEffect(() => {
    const onBack = () => {
      const s = stageRef.current;
      if (s === 'welcome' || s === 'create' || s === 'confirm') {
        router.back();
        return true;
      }
      if (s === 'biometric') {
        skipBiometric();
        return true;
      }
      // done: geri yapma, sadece "Devam" ile çıkış.
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [router, skipBiometric]);

  const handleDigit = (d: string) => {
    setError(false);
    setEntered((prev) => (prev.length >= PIN_LENGTH ? prev : prev + d));
  };
  const handleDelete = () => {
    setError(false);
    setEntered((prev) => prev.slice(0, -1));
  };

  const handleEnableBiometric = () => {
    void (async () => {
      const result = await authenticate(t('lock.biometricPrompt'), t('pinSetup.welcomeCancel'));
      if (!result.success) {
        // Kullanıcı kendisi iptal ettiyse hata gösterme; gerçek başarısızlıkta göster.
        if (result.failure !== 'cancelled' && result.failure !== 'system') {
          setError(true);
        }
        return;
      }
      try {
        await setBiometricEnabled(true);
        setStage('done');
      } catch {
        // Tercih diske yazılamadı → biyometri açık GÖSTERİLMEZ; PIN yine çalışır.
        appAlert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
        setStage('done');
      }
    })();
  };

  const handleDone = () => {
    void (async () => {
      try {
        // Kilit AÇILDIĞINI ancak kalıcılaştığını doğruladıktan sonra kabul et ve yönlen.
        await setLockEnabled(true);
      } catch {
        appAlert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
        return; // Yönlendirme YOK — kullanıcı kilidin açıldığını sanmasın.
      }
      if (returnsBack) {
        goBackOrHome();
        return;
      }
      router.replace('/(tabs)/dashboard');
    })();
  };

  const cancelable = stage === 'welcome' || stage === 'create' || stage === 'confirm';
  const pinStage = stage === 'create' || stage === 'confirm';
  const bioIcon: IconName = 'scan-face';

  const featureRows: { icon: IconName; label: string }[] = [
    { icon: 'key', label: t('pinSetup.featurePin', { defaultValue: '6 haneli kişisel PIN' }) },
    ...(bioAvailable
      ? [
          {
            icon: bioIcon,
            label:
              bioKind === 'fingerprint'
                ? t('pinSetup.featureFingerprint', { defaultValue: 'Parmak iziyle hızlı açılış' })
                : t('pinSetup.featureBiometric', { defaultValue: 'Yüz tanımayla hızlı açılış' }),
          },
        ]
      : []),
    {
      icon: 'shield',
      label: t('pinSetup.featureAutoLock', { defaultValue: 'Her açılışta otomatik kilit' }),
    },
  ];

  const createTitle = changeMode
    ? t('pinSetup.changeTitle', { defaultValue: 'Yeni PIN belirle' })
    : t('pinSetup.createTitle');

  return (
    <InkPinShell
      topRight={
        cancelable ? (
          <IconButton
            icon="x"
            tone="hero"
            size={44}
            accessibilityLabel={t('common.close')}
            onPress={() => router.back()}
          />
        ) : null
      }
    >
      {pinStage ? (
        <View style={styles.flex}>
          <View style={{ marginTop: compact ? 20 : 36 }}>
            <StepBars step={stage === 'create' ? 1 : 2} />
            {/* Alt yazı yok: 6 nokta hane sayısını, adım çubukları onayı zaten anlatıyor. */}
            <InkHeadline
              key={stage}
              title={stage === 'create' ? createTitle : t('pinSetup.confirmTitle')}
            />
          </View>

          <View style={[styles.flex, { minHeight: compact ? 20 : 32 }]} />

          <View style={styles.dotsWrap}>
            <PinDots
              length={PIN_LENGTH}
              current={entered.length}
              error={error}
              tone="dark"
              size={compact ? 14 : 16}
            />
            <View style={[styles.errorSlot, { marginTop: compact ? 10 : 14 }]}>
              {error ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.errorText, { color: colors.onHeroNegative }]}
                >
                  {t('pinSetup.pinMismatch')}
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
            deleteLabel={t('common.delete')}
          />
          {/* Kilit ekranındaki "PIN'imi unuttum" satırıyla aynı alt boşluk → iki ekran aynı oturur. */}
          <View style={{ height: compact ? 12 : 44 }} />
        </View>
      ) : (
        <View style={styles.flex}>
          <View style={[styles.stageTop, { marginTop: compact ? 24 : 44 }]}>
            <InkEmblem
              icon={stage === 'welcome' ? 'lock' : stage === 'biometric' ? bioIcon : 'check'}
            />
            <View style={{ marginTop: compact ? 18 : 26 }}>
              {stage === 'welcome' ? (
                // Alt yazı, altındaki özellik satırlarını tekrarlıyordu.
                <InkHeadline key="welcome" title={t('pinSetup.welcomeTitle')} />
              ) : null}
              {stage === 'biometric' ? (
                <InkHeadline
                  key="biometric"
                  title={t('pinSetup.biometricTitle')}
                  subtitle={
                    error ? t('pinSetup.biometricFailed') : t('pinSetup.biometricSubtitle')
                  }
                  subtitleTone={error ? 'error' : 'muted'}
                />
              ) : null}
              {stage === 'done' ? (
                <InkHeadline
                  key="done"
                  title={t('pinSetup.doneTitle')}
                  subtitle={t('pinSetup.doneSubtitle')}
                />
              ) : null}
            </View>

            {stage === 'welcome' ? (
              // Üst kapsayıcı sola hizalı (flex-start): satırlar tam genişliğe yayılmazsa etiketler
              // sıfır genişlikte kalıp görünmüyordu.
              <View style={[styles.featureWrap, { marginTop: compact ? 16 : 28 }]}>
                <InkFeatureRows rows={featureRows} />
              </View>
            ) : null}
          </View>

          <View style={[styles.flex, { minHeight: compact ? 24 : 36 }]} />

          <View style={styles.actions}>
            {stage === 'welcome' ? (
              <>
                <InkButton
                  label={t('pinSetup.welcomeContinue')}
                  onPress={() => setStage('create')}
                />
                <InkButton
                  label={t('pinSetup.welcomeCancel')}
                  variant="secondary"
                  onPress={() => router.back()}
                />
              </>
            ) : null}
            {stage === 'biometric' ? (
              <>
                <InkButton label={t('pinSetup.biometricEnable')} onPress={handleEnableBiometric} />
                <InkButton
                  label={t('pinSetup.biometricSkip')}
                  variant="secondary"
                  onPress={skipBiometric}
                />
              </>
            ) : null}
            {stage === 'done' ? (
              <InkButton label={t('pinSetup.doneContinue')} onPress={handleDone} />
            ) : null}
          </View>
        </View>
      )}
    </InkPinShell>
  );
}

/** İki adımlı ilerleme: kısa lime çubuklar (oluştur / onayla). Dekoratif. */
function StepBars({ step }: { step: 1 | 2 }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.steps}
    >
      {[1, 2].map((i) => (
        <View
          key={i}
          style={[
            styles.stepBar,
            { backgroundColor: i <= step ? colors.accent : colors.heroContainer },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stageTop: {
    alignItems: 'flex-start',
  },
  featureWrap: { alignSelf: 'stretch' },
  steps: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
  },
  stepBar: {
    width: 28,
    height: 4,
    borderRadius: 2,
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
  actions: {
    width: '100%',
    gap: 10,
  },
});
