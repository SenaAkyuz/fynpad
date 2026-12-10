import { Platform } from 'react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';

/**
 * Android klavye boşluğu. Uygulama uçtan uca (edge-to-edge) çizildiği için Android pencereyi
 * klavyeyle küçültmüyor ve KeyboardAvoidingView yeterli boşluğu açmıyordu: klavye alt butonu
 * ("Aboneliği ekle", "Giriş yap") ve not alanını örtüyordu. Bu boşluk klavyenin gerçek
 * yüksekliğini UI thread'de kare kare izler; içerik klavyeyle birlikte yukarı kayar.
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
  const style = useAnimatedStyle(() => ({
    height: Math.max(0, keyboard.height.get() - offset),
  }));
  return <Animated.View pointerEvents="none" style={style} />;
}
