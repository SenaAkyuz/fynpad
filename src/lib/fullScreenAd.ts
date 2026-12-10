import { Platform } from 'react-native';

/**
 * Tam ekran reklam formatları (interstitial, rewarded, app open) için ortak ön-yükleme /
 * yeniden-deneme / "ekranda mı" takibi. Format modülleri yalnızca kendi SDK sınıfını ve
 * event bağlamasını yazar; yaşam döngüsü burada TEK yerde durur.
 */

/** Format modülünün SDK nesnesi için döndürdüğü minimal arayüz. */
export type AdHandle = {
  load: () => void;
  show: () => Promise<void>;
};

/** Format modülü, SDK event'lerini bu callback'lere bağlar. */
export type AdCallbacks = {
  onLoaded: () => void;
  onOpened: () => void;
  onClosed: () => void;
  onError: () => void;
};

export type FullScreenAdController = {
  /** Yüklemeyi başlatır (idempotent). Consent + SDK init'ten SONRA çağrılmalı. */
  start: () => void;
  /** Hazır değilse ve yüklenmiyorsa yeni yükleme tetikler (ör. ekran açılırken). */
  ensureLoaded: () => void;
  isReady: () => boolean;
  /** Gösterir; hazır değilse false döner (çağıran akışı engellememeli). */
  show: () => boolean;
};

const RETRY_BASE_MS = 15 * 1000;
const RETRY_MAX_MS = 5 * 60 * 1000;
const MAX_AUTO_RETRIES = 5;

/** Şu an ekranda tam ekran reklam var mı (formattan bağımsız). */
let activeSince: number | null = null;
let lastClosedAt = 0;

/** Reklam bu kadar süredir "açık" görünüyorsa takılı kalmış sayılır (güvenlik supabı). */
const ACTIVE_STALE_MS = 3 * 60 * 1000;

/**
 * Tam ekran reklam göründüğü sürece true. Reklam ayrı bir Activity açtığı için RN AppState
 * 'background'a düşer — kilit mantığı (useAppLifecycle) ve App Open tetikleyicisi bunu
 * "kullanıcı uygulamadan çıktı" diye yanlış okumasın diye kullanılır.
 */
export function isFullScreenAdActive(): boolean {
  return activeSince !== null && Date.now() - activeSince < ACTIVE_STALE_MS;
}

/** Son tam ekran reklamın kapandığı an (ms epoch, hiç yoksa 0). */
export function getLastFullScreenAdClosedAt(): number {
  return lastClosedAt;
}

export function createFullScreenAdController(options: {
  /** Boş string = bu format kapalı (prod'da ID girilmemiş). */
  unitId: string;
  create: (callbacks: AdCallbacks) => AdHandle;
  /** Yüklenen reklam bu süreden eskiyse atılıp yenisi yüklenir (App Open için). */
  maxAgeMs?: number;
}): FullScreenAdController {
  const { unitId, create, maxAgeMs } = options;
  const enabled = Platform.OS !== 'web' && unitId.length > 0;

  let ad: AdHandle | null = null;
  let started = false;
  let loaded = false;
  let loading = false;
  let loadedAt = 0;
  let showing = false;
  let retryCount = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  function clearRetry() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function load() {
    if (!enabled || loading) return;
    clearRetry();
    loaded = false;
    loading = true;
    try {
      // Her yüklemede TAZE instance: eski instance + listener'ları GC olur.
      const next = create({
        onLoaded: () => {
          loaded = true;
          loading = false;
          loadedAt = Date.now();
          retryCount = 0;
        },
        onOpened: () => {
          showing = true;
          activeSince = Date.now();
        },
        onClosed: () => {
          if (showing) {
            showing = false;
            activeSince = null;
            lastClosedAt = Date.now();
          }
          loaded = false;
          loading = false;
          load();
        },
        onError: () => {
          const wasShowing = showing;
          showing = false;
          if (wasShowing) {
            activeSince = null;
            lastClosedAt = Date.now();
          }
          loaded = false;
          loading = false;
          scheduleRetry();
        },
      });
      ad = next;
      next.load();
    } catch (e) {
      loading = false;
      if (__DEV__) console.warn('[FynPad/ads] load failed:', e);
    }
  }

  // Doldurma (no-fill) / ağ hatasında yeniden dene. Eskiden hata sonrası bir daha HİÇ
  // yüklenmiyordu → tek bir no-fill oturum boyunca o formatın gelirini sıfırlıyordu.
  function scheduleRetry() {
    if (retryCount >= MAX_AUTO_RETRIES) return; // sonrası ensureLoaded() ile talep üzerine
    const delay = Math.min(RETRY_BASE_MS * 2 ** retryCount, RETRY_MAX_MS);
    retryCount += 1;
    clearRetry();
    retryTimer = setTimeout(load, delay);
  }

  function isFresh(): boolean {
    return !maxAgeMs || Date.now() - loadedAt < maxAgeMs;
  }

  function ensureLoaded() {
    if (!enabled || !started) return;
    if (loaded && !isFresh()) {
      loaded = false;
    }
    if (!loaded && !loading) {
      retryCount = 0;
      load();
    }
  }

  function show(): boolean {
    if (!enabled || !started || !ad) return false;
    if (!loaded || !isFresh()) {
      ensureLoaded();
      return false;
    }
    if (isFullScreenAdActive()) return false;
    const current = ad;
    // show() ÇAĞRILMADAN önce işaretle: native reklam Activity'si açılırken gelen AppState
    // 'background' event'i kilitlemeyi/app-open'ı tetiklemesin.
    activeSince = Date.now();
    showing = true;
    current.show().catch(() => {
      showing = false;
      activeSince = null;
      loaded = false;
      loading = false;
      load();
    });
    return true;
  }

  return {
    start() {
      if (!enabled || started) return;
      started = true;
      load();
    },
    ensureLoaded,
    isReady: () => enabled && started && loaded && isFresh(),
    show,
  };
}
