import { forwardRef, useState, type ElementRef } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/** Güçlü ease-out: basışta gecikme hissi yok (bkz. .claude/skills/animate-expo). */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** Basış ölçeği ön ayarları: büyük yüzey ne kadar büyükse o kadar az küçülür. */
export const PRESS_SCALE = {
  /** Tam genişlik liste satırı. */
  row: 0.98,
  /** Kart, karo. */
  card: 0.975,
  /** Buton, çip. */
  button: 0.97,
  /** Küçük yuvarlak ikon butonu (Emil: 0.95–0.98 aralığının altına inilmez). */
  icon: 0.95,
} as const;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type MotionPressableProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  /** Basılıyken ölçek (1 = hareketsiz). Varsayılan kart ölçeği. */
  scaleTo?: number;
};

/**
 * Pressable'ın yerine geçen, basışta yumuşakça küçülüp bırakınca geri dönen düğme.
 * - Geri bildirim parmak değdiği anda başlar (press-in), işlem bırakınca (onPress) olur.
 * - Yalnız `transform` canlandırılır, UI iş parçacığında çalışır; JS meşgulken de akıcıdır.
 * - Hareketi azalt açıksa ölçek uygulanmaz; mevcut basılı stiller (opaklık vb.) aynen çalışır.
 * - Stil fonksiyonu ({ pressed }) ve çocuk fonksiyonu desteklenir: Pressable ile aynı API.
 */
export const MotionPressable = forwardRef<ElementRef<typeof Pressable>, MotionPressableProps>(
  function MotionPressable(
    { style, scaleTo = PRESS_SCALE.card, onPressIn, onPressOut, children, pressRetentionOffset, ...rest },
    ref
  ) {
    const reduceMotion = useReducedMotion();
    const [pressed, setPressed] = useState(false);
    const scale = useSharedValue(1);
    const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
    const state = { pressed, hovered: false } as PressableStateCallbackType;
    const resolved = typeof style === 'function' ? style(state) : style;

    return (
      <AnimatedPressable
        ref={ref}
        {...rest}
        pressRetentionOffset={pressRetentionOffset ?? 12}
        onPressIn={(e: GestureResponderEvent) => {
          setPressed(true);
          if (!reduceMotion && scaleTo !== 1) {
            scale.set(withTiming(scaleTo, { duration: 120, easing: EASE_OUT }));
          }
          onPressIn?.(e);
        }}
        onPressOut={(e: GestureResponderEvent) => {
          setPressed(false);
          // Bırakış basıştan hızlı ve kararlı: sistem cevap veriyor.
          scale.set(withTiming(1, { duration: 160, easing: EASE_OUT }));
          onPressOut?.(e);
        }}
        style={[resolved, animStyle]}
      >
        {typeof children === 'function' ? children(state) : children}
      </AnimatedPressable>
    );
  }
);
