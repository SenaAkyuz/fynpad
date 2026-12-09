import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  SlideInDown,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { SCRIM, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Tüm sheet ve modal seçicilerin yatay iç boşluğu (başlık, gövde, alt alan). */
export const SHEET_PADDING_X = 20;

export type SheetHeaderProps = {
  title: string;
  /** Başlığın altında kısa açıklama (isteğe bağlı). */
  subtitle?: string;
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Ortak sheet başlığı: solda 20/600 başlık (+ isteğe bağlı açıklama), sağda 32pt yuvarlak kapat
 * (hitSlop ile 44pt dokunma alanı). SheetScreen ve BottomSheet bunu kullanır.
 */
export function SheetHeader({ title, subtitle, onClose, style }: SheetHeaderProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.header, style]}>
      <View style={styles.titles}>
        <Text variant="headlineMd" accessibilityRole="header" numberOfLines={2} style={styles.title}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodyMd" color="onSurfaceVariant">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="x"
        size={32}
        style={{ backgroundColor: colors.surfaceContainer }}
        accessibilityLabel={t('common.close')}
        onPress={onClose}
      />
    </View>
  );
}

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Gövdenin altında sabit duran alan (ana buton vb.). */
  footer?: ReactNode;
  /**
   * Sabit sheet yüksekliği (ör. arama listesi daralınca sheet zıplamasın: '82%').
   * Verilmezse sheet içerik kadar uzar; en fazla ekranın üst güvenli alanına kadar.
   */
  height?: DimensionValue;
  /** Gövdeye ek stil (gap vb.). Gövde zaten 20pt yatay boşluklu. */
  bodyStyle?: StyleProp<ViewStyle>;
};

/** Bu kadar aşağı çekilen ya da hızla fırlatılan sheet kapanır. */
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;

/**
 * Alttan açılan modal sayfa (RN Modal). Tek kap: üst köşeler 28, tema yüzeyi, alt güvenli alan
 * boşluğu, karartılmış arka plan (dokununca kapanır), tutamak ve ortak SheetHeader. Tutamak +
 * başlık şeridi aşağı sürüklenince sheet parmağı 1:1 izler; eşik ya da hız aşılırsa aşağı kayıp
 * kapanır, aşılmazsa yayla yerine döner. Gövde (kaydırılan listeler, takvim) sürüklemeyi almaz.
 * Ekran okuyucuda kapanış yolu kapat butonu ve Android geri tuşudur.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  height,
  bodyStyle,
}: BottomSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const dragY = useSharedValue(0);
  const sheetH = useSharedValue(600);

  // Her açılış sıfırdan başlar (önceki sürükleyerek kapanıştan kalan ofset taşınmaz).
  useEffect(() => {
    if (visible) dragY.set(0);
  }, [visible, dragY]);

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onUpdate((e) => {
      // Yukarı çekişte direnç: sheet yerinden kopmaz ama parmağa tepki verir.
      dragY.set(e.translationY >= 0 ? e.translationY : -Math.sqrt(-e.translationY) * 2);
    })
    .onEnd((e) => {
      const shouldClose = dragY.get() > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY;
      if (shouldClose) {
        dragY.set(
          withTiming(sheetH.get() + 40, { duration: 200, easing: Easing.out(Easing.cubic) }, (done) => {
            if (done) scheduleOnRN(onClose);
          })
        );
      } else {
        dragY.set(withSpring(0, { damping: 28, stiffness: 320, mass: 0.8 }));
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: dragY.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragY.get(), [0, sheetH.get()], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {/* RN Modal ayrı bir kök: Android'de jestler için kendi GestureHandlerRootView'i gerekir. */}
      <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.root, { paddingTop: insets.top + spacing.xl }]}>
            <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
              <Pressable
                style={StyleSheet.absoluteFill}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={onClose}
              />
            </Animated.View>
            <Animated.View
              entering={reduceMotion ? undefined : SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
              accessibilityViewIsModal
              onLayout={(e) => sheetH.set(e.nativeEvent.layout.height)}
              style={[
                styles.sheet,
                {
                  backgroundColor: colors.surfaceContainerLowest,
                  paddingBottom: Math.max(insets.bottom, spacing.xl),
                },
                height != null ? { height } : null,
                sheetStyle,
              ]}
            >
              <GestureDetector gesture={pan}>
                <View collapsable={false}>
                  <View style={styles.handleZone} importantForAccessibility="no-hide-descendants">
                    <View style={[styles.handle, { backgroundColor: colors.outline }]} />
                  </View>
                  <SheetHeader title={title} subtitle={subtitle} onClose={onClose} style={styles.sheetHeader} />
                </View>
              </GestureDetector>
              <View style={[styles.body, height != null && styles.flex, bodyStyle]}>{children}</View>
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: SCRIM },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  titles: { flex: 1, gap: 2 },
  title: { fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  // Tutamak, sürükleme şeridinin bir parçası; 36×5 (HeroScreen tutamağıyla aynı).
  handleZone: { alignItems: 'center', paddingTop: 8, paddingBottom: 4 },
  handle: { width: 36, height: 5, borderRadius: 3 },
  sheetHeader: { paddingTop: spacing.sm },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '100%',
    flexShrink: 1,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  body: {
    flexShrink: 1,
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.sm,
  },
  footer: {
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.md,
    gap: 10,
  },
});
