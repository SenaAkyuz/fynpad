import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, BackHandler, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PinDots } from '@/components/ui/PinDots';
import { PinKeypad } from '@/components/ui/PinKeypad';
import { Text } from '@/components/ui/Text';
import { authenticate, canUseBiometric } from '@/lib/biometric';
import { PIN_LENGTH, setPin } from '@/lib/pin';
import { useLockStore } from '@/stores/useLockStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Stage = 'welcome' | 'create' | 'confirm' | 'biometric' | 'done';

/**
 * PIN kurulum akışı — Expo Router route'u. Dashboard'dan router.push('/pin-setup').
 * Tek ekran içinde stage state machine: welcome → create → confirm → (biometric) → done.
 */
export default function PinSetupScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 700;
  const router = useRouter();

  const setLockEnabled = useLockStore((s) => s.setLockEnabled);
  const setBiometricEnabled = useLockStore((s) => s.setBiometricEnabled);

  const [stage, setStage] = useState<Stage>('welcome');
  const [pin, setPinValue] = useState('');
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);

  const stageRef = useRef<Stage>(stage);
  stageRef.current = stage;
  const busy = useRef(false);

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
        Alert.alert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
        return;
      }
      const canBio = await canUseBiometric();
      busy.current = false;
      setStage(canBio ? 'biometric' : 'done');
    })();
  }, [stage, entered, pin, t]);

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
        Alert.alert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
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
        Alert.alert(t('pinSetup.saveFailedTitle'), t('pinSetup.saveFailedMessage'));
        return; // Yönlendirme YOK — kullanıcı kilidin açıldığını sanmasın.
      }
      router.replace('/(tabs)/dashboard');
    })();
  };

  const cancelable = stage === 'welcome' || stage === 'create' || stage === 'confirm';

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + (compact ? spacing.sm : spacing.md),
          paddingBottom: insets.bottom + (compact ? spacing.lg : spacing.xl),
        },
      ]}
    >
      <View style={styles.column}>
        <View style={styles.topBar}>
          {cancelable ? (
            <IconButton
              icon="x"
              accessibilityLabel={t('common.close')}
              onPress={() => router.back()}
            />
          ) : (
            <View style={styles.topBarPlaceholder} />
          )}
        </View>

        {stage === 'welcome' ? (
          <CenteredStage
            title={t('pinSetup.welcomeTitle')}
            subtitle={t('pinSetup.welcomeSubtitle')}
            icon={<StageIcon name="lock" />}
          >
            <Button label={t('pinSetup.welcomeContinue')} onPress={() => setStage('create')} />
            <Button
              label={t('pinSetup.welcomeCancel')}
              variant="secondary"
              onPress={() => router.back()}
            />
          </CenteredStage>
        ) : null}

        {stage === 'create' || stage === 'confirm' ? (
          <View style={styles.pinStage}>
            <View style={[styles.header, { marginTop: compact ? spacing.md : 28 }]}>
              <Text
                style={[styles.pinTitle, { color: colors.onSurface }]}
                accessibilityRole="header"
              >
                {stage === 'create' ? t('pinSetup.createTitle') : t('pinSetup.confirmTitle')}
              </Text>
              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centerText}>
                {stage === 'create' ? t('pinSetup.createSubtitle') : t('pinSetup.confirmSubtitle')}
              </Text>
            </View>

            <View style={[styles.dotsWrap, { marginTop: compact ? 28 : 40 }]}>
              <PinDots length={PIN_LENGTH} current={entered.length} error={error} />
              <View style={styles.errorSlot}>
                {error ? (
                  <Text variant="labelMd" color="error" style={styles.centerText}>
                    {t('pinSetup.pinMismatch')}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.spacer} />

            <PinKeypad
              onDigit={handleDigit}
              onDelete={handleDelete}
              deleteLabel={t('common.delete')}
            />
          </View>
        ) : null}

        {stage === 'biometric' ? (
          <CenteredStage
            title={t('pinSetup.biometricTitle')}
            subtitle={t('pinSetup.biometricSubtitle')}
            icon={<StageIcon name="scan-face" />}
          >
            {error ? (
              <Text variant="labelMd" color="error" style={styles.centerText}>
                {t('pinSetup.biometricFailed')}
              </Text>
            ) : null}
            <Button label={t('pinSetup.biometricEnable')} onPress={handleEnableBiometric} />
            <Button
              label={t('pinSetup.biometricSkip')}
              variant="secondary"
              onPress={skipBiometric}
            />
          </CenteredStage>
        ) : null}

        {stage === 'done' ? (
          <CenteredStage
            title={t('pinSetup.doneTitle')}
            subtitle={t('pinSetup.doneSubtitle')}
            icon={<StageIcon name="check" done />}
          >
            <Button label={t('pinSetup.doneContinue')} onPress={handleDone} />
          </CenteredStage>
        ) : null}
      </View>
    </View>
  );
}

function CenteredStage({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.centered}>
      <View style={styles.centeredContent}>
        {icon}
        <Text style={[styles.pinTitle, { color: colors.onSurface }]} accessibilityRole="header">
          {title}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centerText}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.actions}>{children}</View>
    </View>
  );
}

/**
 * Aşama ikonu: beyaz daire + mürekkep ikon. "done" aşamasında mürekkep daire + lime onay
 * (lime yalnızca koyu yüzey üstünde).
 */
function StageIcon({ name, done = false }: { name: IconName; done?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.iconCircle,
        { backgroundColor: done ? colors.hero : colors.surfaceContainerLowest },
      ]}
    >
      <Icon
        name={name}
        size={34}
        color={done ? colors.accent : colors.onSurface}
        strokeWidth={done ? 2.4 : 1.9}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  topBarPlaceholder: {
    height: 40,
  },
  centered: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: spacing.xl,
  },
  centeredContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  actions: {
    width: '100%',
    gap: 10,
  },
  pinStage: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    gap: 10,
  },
  pinTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -1,
    textAlign: 'center',
  },
  centerText: {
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
  spacer: {
    flex: 1,
    minHeight: spacing.lg,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
});
