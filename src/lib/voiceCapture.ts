/**
 * Sesle işlem ekleme: konuşma YALNIZCA CİHAZDA metne çevrilir (Android 13+ cihaz içi tanıyıcı,
 * iOS'ta Speech framework'ün cihaz içi modu). Cihaz içi tanıma yoksa özellik kapalı kalır;
 * buluta (ağ tabanlı tanımaya) geçiş YAPILMAZ. Ses kaydedilmez/saklanmaz.
 * Mikrofon (iOS'ta ayrıca konuşma tanıma) izni yalnızca kullanıcı mikrofona dokunduğunda istenir.
 * Yerel modül tembel yüklenir: modül içermeyen eski geliştirme istemcisi çökmez.
 *
 * iOS ayrıntıları:
 *  - Speech framework, konuşma tanıma izni verilmeden cihaz içi desteği "yok" bildirebilir. Bu
 *    yüzden iOS'ta önce izin istenir, destek sonra sorulur; izin yokken mikrofon pasif yapılmaz.
 *  - Destek kontrolü cihazın sistem dilinin tanıyıcısıyla yapılır. İstenen dil cihaz içi değilse
 *    yerel modül sessizce Apple sunucusuna düşer; bunu önlemek için uygulama dili sistem diliyle
 *    aynı değilse başlatılmaz.
 *  - Cihaz içi model, o dilin klavyesinde Dikte açıkken iOS tarafından indirilir.
 */
import { Platform } from 'react-native';

import { withExternalActivity } from '@/lib/externalActivity';
export type VoiceStatus =
  | 'ok'
  | 'cancelled'
  | 'denied'
  | 'unsupported'
  | 'noModel'
  | 'noSpeech'
  | 'updateRequired'
  | 'failed';

export type VoiceResult = { status: VoiceStatus; text?: string };

type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

const MAX_MS = 15_000;
let current: { stop: () => void; abort: () => void } | null = null;

/** Yerel modül yükleyicisi, platform ve sistem dili; testlerde değiştirilebilir. */
export const voiceInternals = {
  async load(): Promise<SpeechModule | null> {
    try {
      return (await import('expo-speech-recognition')).ExpoSpeechRecognitionModule;
    } catch {
      return null;
    }
  },
  platform: (): string => Platform.OS,
  async deviceLanguage(): Promise<string | null> {
    try {
      return (await import('expo-localization')).getLocales()[0]?.languageCode ?? null;
    } catch {
      return null;
    }
  },
};
const load = () => voiceInternals.load();
const isIos = () => voiceInternals.platform() === 'ios';

/** iOS: istenen dil sistem diliyle aynı mı (değilse destek kontrolü o dil için geçerli değil). */
async function iosLanguageMatches(locale: 'tr' | 'en'): Promise<boolean> {
  const lang = await voiceInternals.deviceLanguage();
  return lang == null || lang.toLowerCase() === locale;
}

/**
 * Cihazın gerçek çevrimdışı (cihaz içi) tanıma desteği; Android sürümüne bakılmaz.
 * false: desteklenmiyor (mikrofon pasif). null: bilinmiyor (eski istemci) → dokununca denenir.
 */
export async function voiceSupported(): Promise<boolean | null> {
  const M = await load();
  if (!M) return null;
  try {
    // iOS: izin verilmeden gelen "yok" yanıtı güvenilmez → bilinmiyor, dokununca denenir.
    if (isIos() && !(await M.getPermissionsAsync()).granted) return null;
    return M.supportsOnDeviceRecognition();
  } catch {
    return null;
  }
}

/** Dinlemeyi bitirir; o ana kadar tanınan metin sonuç olarak döner. */
export function stopListening() {
  current?.stop();
}

/** Dinlemeyi iptal eder (ekran kapanırken); sonuç 'cancelled'. */
export function abortListening() {
  current?.abort();
}

export async function listenOnce(
  locale: 'tr' | 'en',
  onPartial?: (text: string) => void
): Promise<VoiceResult> {
  if (current) return { status: 'cancelled' };
  const M = await load();
  if (!M) return { status: 'updateRequired' };
  try {
    // Cihaz içi tanıma yoksa başlatma: ağ tabanlı tanımaya düşmesin. Android'de destek izinden
    // önce sorulur (gereksiz izin istenmez); iOS'ta yanıt ancak izinden sonra güvenilirdir.
    if (!isIos() && !M.supportsOnDeviceRecognition()) return { status: 'unsupported' };
    const perm = await withExternalActivity(() => M.requestPermissionsAsync());
    if (!perm.granted) return { status: 'denied' };
    if (isIos() && (!M.supportsOnDeviceRecognition() || !(await iosLanguageMatches(locale)))) {
      return { status: 'unsupported' };
    }
  } catch {
    return { status: 'updateRequired' };
  }

  return new Promise<VoiceResult>((resolve) => {
    let text = '';
    let done = false;
    let aborted = false;
    const subs = [
      M.addListener('result', (e) => {
        const best = e.results[0]?.transcript?.trim();
        if (best) {
          text = best;
          onPartial?.(best);
        }
      }),
      M.addListener('error', (e) => {
        const map: Record<string, VoiceStatus> = {
          'not-allowed': 'denied',
          'no-speech': 'noSpeech',
          'speech-timeout': 'noSpeech',
          'language-not-supported': 'noModel',
          'service-not-allowed': 'unsupported',
          aborted: 'cancelled',
        };
        finish({ status: aborted ? 'cancelled' : (map[e.error] ?? 'failed') });
      }),
      M.addListener('end', () => {
        finish(
          aborted ? { status: 'cancelled' } : text ? { status: 'ok', text } : { status: 'noSpeech' }
        );
      }),
    ];
    const timer = setTimeout(() => M.stop(), MAX_MS);
    function finish(r: VoiceResult) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      subs.forEach((s) => s.remove());
      current = null;
      resolve(r);
    }
    current = {
      stop: () => M.stop(),
      abort: () => {
        aborted = true;
        M.abort();
      },
    };
    try {
      M.start({
        lang: locale === 'tr' ? 'tr-TR' : 'en-US',
        interimResults: true,
        continuous: false,
        requiresOnDeviceRecognition: true,
        addsPunctuation: false,
      });
    } catch {
      finish({ status: 'failed' });
    }
  });
}

/**
 * Android 13+: dilin cihaz içi modelini (ücretsiz, Google) indirir. iOS'ta modeller sistemle
 * gelir; indirme gerekmez. Sonuç: indirme tamamlandı/iletişim penceresi açıldı ise true.
 */
export async function downloadVoiceModel(locale: 'tr' | 'en'): Promise<boolean> {
  const M = await load();
  if (!M) return false;
  try {
    const r = await withExternalActivity(() =>
      M.androidTriggerOfflineModelDownload({ locale: locale === 'tr' ? 'tr-TR' : 'en-US' })
    );
    return r.status !== 'download_canceled';
  } catch {
    return false;
  }
}
