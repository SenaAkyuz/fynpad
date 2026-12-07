// Ağırlıkları paket kök index'inden değil alt-yol modüllerinden import ediyoruz:
// kök index tüm ağırlıkları (italic dahil) require ettiği için Metro hepsini bundle'a
// gömerdi. Alt-yol import'u yalnızca kullanılan TTF'leri gömer.
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold';

/** Root layout'taki useFonts(fontMap) ile yüklenir. */
export const fontMap = {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
};
