import { useEffect } from 'react';
import { Keyboard, Platform } from 'react-native';
import Animated, {
  KeyboardState,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

/**
 * Android klavye boşluğu. Uygulama uçtan uca (edge-to-edge) çizildiği için Android pencereyi
 * klavyeyle küçültmüyor ve KeyboardAvoidingView yeterli boşluğu açmıyordu: klavye alt butonu
 * ("Aboneliği ekle", "Giriş yap") ve not alanını örtüyordu. Bu boşluk klavyenin gerçek
 * yüksekliğini UI thread'de kare kare izler; içerik klavyeyle birlikte yukarı kayar.
 *
 * Fiziksel (Bluetooth/donanım) klavye bağlıyken ekran klavyesi hiç çizilmez ama klavye "açık"
 * bildirilebiliyor: o durumda boşluk açılmaz (sistemin görünür klavye bilgisiyle doğrulanır).
 *
 * `offset`: altta zaten bırakılmış boşluk (çoğunlukla güvenli alan), iki kez eklenmesin.
 * iOS'ta hiçbir şey çizmez (orada KeyboardAvoidingView doğru çalışıyor).
 */
export function KeyboardSpacer({ offset = 0 }: { offset?: number }) {
  if (Platform.OS !== 'android') return null;
  return <AndroidKeyboardSpacer offset={offset} />;
}

function AndroidKeyboardSpacer({ offset }: { offset: number }) {
  const keyboard = useAnimatedKeyboard();
  const visible = useSharedValue(Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => visible.set(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => visible.set(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);
  const style = useAnimatedStyle(() => {
    const state = keyboard.state.get();
    // Açılış/kapanış hareketi sırasında kare kare izle; yerleşince yalnız klavye gerçekten görünürse.
    const moving = state === KeyboardState.OPENING || state === KeyboardState.CLOSING;
    const h = moving || visible.get() ? keyboard.height.get() : 0;
    return { height: Math.max(0, h - offset) };
  });
  return <Animated.View pointerEvents="none" style={style} />;
}
