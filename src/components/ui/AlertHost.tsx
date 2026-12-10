import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, StyleSheet, View, type AlertButton } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { EASE_OUT, MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';
import { Text } from '@/components/ui/Text';
import { dismissAlert, subscribeAlerts, type AppAlertRequest } from '@/lib/appAlert';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Android onay/uyarı penceresi (bkz. lib/appAlert). Kökte bir kez durur; kuyruktaki ilk isteği
 * gösterir. Görünüm: yüzey kartı (24 köşe), başlık + soluk mesaj, altta tam yuvarlak butonlar —
 * yıkıcı eylem kırmızı, vazgeç yumuşak gri, diğerleri mürekkep/lime (Button ile aynı palet).
 * Hareket: arka plan kararır, kart %96'dan büyüyerek ve belirerek gelir (180ms ease-out).
 * Geri tuşu: "Vazgeç" butonu varsa onu çalıştırır; yoksa yalnız cancelable ise kapatır.
 */
export function AlertHost() {
  const [queue, setQueue] = useState<AppAlertRequest[]>([]);
  useEffect(() => subscribeAlerts(setQueue), []);
  if (Platform.OS !== 'android') return null;
  const current = queue[0];
  if (!current) return null;
  return <AlertDialog key={current.id} request={current} />;
}

function AlertDialog({ request }: { request: AppAlertRequest }) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const reduceMotion = useReducedMotion();
  const dark = resolved === 'dark';

  const buttons: AlertButton[] = request.buttons.length > 0 ? request.buttons : [{ text: t('common.ok') }];
  const cancelButton = buttons.find((b) => b.style === 'cancel');
  const cancelable = request.options?.cancelable === true;

  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) progress.set(withTiming(1, { duration: 180, easing: EASE_OUT }));
  }, [progress, reduceMotion]);
  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: 0.96 + progress.get() * 0.04 }],
  }));

  // Native Alert gibi: pencere hemen kapanır, butonun geri çağrısı aynen çalışır.
  const press = (b: AlertButton) => {
    dismissAlert(request.id);
    b.onPress?.();
  };
  const back = () => {
    if (cancelButton) press(cancelButton);
    else if (cancelable) {
      dismissAlert(request.id);
      request.options?.onDismiss?.();
    }
  };

  const palette = (b: AlertButton) => {
    if (b.style === 'destructive') return { bg: colors.tertiary, fg: colors.onTertiary };
    if (b.style === 'cancel') return { bg: colors.surfaceContainerHigh, fg: colors.onSurface };
    return dark ? { bg: colors.accent, fg: colors.onAccent } : { bg: colors.primary, fg: colors.onPrimary };
  };

  // İki buton yan yana (vazgeç solda), daha fazlası alt alta (vazgeç en altta).
  const row = buttons.length === 2;
  const ordered = cancelButton
    ? row
      ? [cancelButton, ...buttons.filter((b) => b !== cancelButton)]
      : [...buttons.filter((b) => b !== cancelButton), cancelButton]
    : buttons;

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={back}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no"
          onPress={cancelable ? back : undefined}
        />
      </Animated.View>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }, cardStyle]}
        >
          <Text variant="headlineSm" style={{ color: colors.onSurface }}>
            {request.title}
          </Text>
          {request.message ? (
            <Text variant="bodyMd" style={[styles.message, { color: colors.onSurfaceVariant }]}>
              {request.message}
            </Text>
          ) : null}
          <View style={[styles.actions, row && styles.actionsRow]}>
            {ordered.map((b, i) => {
              const p = palette(b);
              return (
                <MotionPressable
                  key={`${b.text}-${i}`}
                  scaleTo={PRESS_SCALE.button}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  onPress={() => press(b)}
                  style={[styles.button, row && styles.buttonFlex, { backgroundColor: p.bg }]}
                >
                  <Text variant="labelMd" numberOfLines={1} style={[styles.buttonLabel, { color: p.fg }]}>
                    {b.text ?? t('common.ok')}
                  </Text>
                </MotionPressable>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  message: { marginTop: spacing.sm, fontSize: 15, lineHeight: 21 },
  actions: { marginTop: spacing.xl, gap: spacing.sm },
  actionsRow: { flexDirection: 'row' },
  button: {
    minHeight: 48,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonFlex: { flex: 1 },
  buttonLabel: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 15 },
});
