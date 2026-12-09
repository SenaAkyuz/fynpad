/**
 * Fiş fotoğrafı → metin, TAMAMEN CİHAZDA: Android'de Google ML Kit (Play Hizmetleri, cihaz içi
 * model), iOS'ta Apple Vision. Görüntü hiçbir sunucuya gönderilmez; bulut OCR'a geçiş yoktur.
 * Kamera izni yalnızca kullanıcı "Fotoğraf çek"e dokunduğunda istenir; galeri seçimi sistem
 * seçicisiyle yapılır (Android 13+/iOS 14+ izin gerektirmez).
 * Yerel modüller tembel yüklenir: modül içermeyen eski geliştirme istemcisi çökmez.
 */
import { withExternalActivity } from '@/lib/externalActivity';
export type ReceiptSource = 'camera' | 'library';

export type ReceiptCaptureResult =
  | { status: 'ok'; blocks: string[] }
  | { status: 'cancelled' | 'denied' | 'unsupported' | 'updateRequired' | 'failed' };

async function loadModules() {
  try {
    const [picker, ocr] = await Promise.all([
      import('expo-image-picker'),
      import('expo-text-extractor'),
    ]);
    return { picker, ocr };
  } catch {
    return null;
  }
}

/** Uygulama önbelleğine kopyalanan geçici fotoğrafı siler (fiş cihazda bile birikmesin). */
async function discard(uri: string) {
  try {
    const { File, Paths } = await import('expo-file-system');
    if (uri.startsWith(Paths.cache.uri)) new File(uri).delete();
  } catch {
    // Silinemezse sistem önbelleği zamanla temizler.
  }
}

export async function captureReceipt(source: ReceiptSource): Promise<ReceiptCaptureResult> {
  const mods = await loadModules();
  if (!mods) return { status: 'updateRequired' };
  const { picker, ocr } = mods;
  if (!ocr.isSupported) return { status: 'unsupported' };

  let uri: string;
  try {
    if (source === 'camera') {
      const perm = await withExternalActivity(() => picker.requestCameraPermissionsAsync());
      if (!perm.granted) return { status: 'denied' };
    }
    const options = { mediaTypes: ['images' as const], quality: 0.8, exif: false };
    const res = await withExternalActivity(() =>
      source === 'camera'
        ? picker.launchCameraAsync(options)
        : picker.launchImageLibraryAsync(options)
    );
    if (res.canceled || !res.assets?.[0]?.uri) return { status: 'cancelled' };
    uri = res.assets[0].uri;
  } catch {
    return { status: 'failed' };
  }

  try {
    const blocks = await ocr.extractTextFromImage(uri);
    return { status: 'ok', blocks: blocks.filter((b) => typeof b === 'string') };
  } catch {
    return { status: 'failed' };
  } finally {
    void discard(uri);
  }
}
