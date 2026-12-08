import { useRouter as useExpoRouter } from 'expo-router';
import { useMemo } from 'react';
import { Platform } from 'react-native';

/**
 * Uygulama genelinde gezinme kuralları (tek yer):
 *  - Çift dokunuş aynı ekranı iki kez açmasın: kısa süre içinde ikinci push/navigate yok sayılır.
 *  - Kapat/geri, geri gidilecek ekran yoksa (widget/bildirim ile soğuk açılış) ana sayfaya döner;
 *    çarpı hiçbir zaman "ölü" kalmaz.
 *  - Modal → modal geçişi tek yardımcıyla: önce mevcut sayfa kapanır, yenisi bir sonraki karede açılır.
 */
export const NAV_GUARD_MS = 600;

let lastNavAt = 0;

/** Saf karar (test edilebilir): bu an yeni bir ekran açılabilir mi? */
export function allowNavigation(now: number, last: number, guardMs = NAV_GUARD_MS): boolean {
  return now - last >= guardMs;
}

/** Son ekran açılışından bu yana geçen süre (reklam zamanlaması için). */
export function msSinceLastNavigation(now = Date.now()): number {
  return now - lastNavAt;
}

function claimNavigation(): boolean {
  const now = Date.now();
  if (!allowNavigation(now, lastNavAt)) return false;
  lastNavAt = now;
  return true;
}

type ExpoRouter = ReturnType<typeof useExpoRouter>;

export type AppRouter = ExpoRouter & {
  /** Açık sayfayı kapatıp başka bir sayfa açar (ör. Hızlı ekle → Transfer). */
  switchTo: ExpoRouter['push'];
};

/** expo-router `useRouter` yerine kullanılır; API aynıdır. */
export function useRouter(): AppRouter {
  const r = useExpoRouter();
  return useMemo<AppRouter>(() => {
    const push: ExpoRouter['push'] = (href, options) => {
      if (!claimNavigation()) return;
      r.push(href, options);
    };
    const navigate: ExpoRouter['navigate'] = (href, options) => {
      if (!claimNavigation()) return;
      r.navigate(href, options);
    };
    const back: ExpoRouter['back'] = () => {
      if (r.canGoBack()) r.back();
      else r.replace('/');
    };
    const switchTo: ExpoRouter['push'] = (href, options) => {
      if (!claimNavigation()) return;
      if (r.canDismiss()) r.dismiss();
      else if (r.canGoBack()) r.back();
      // iOS sayfa kapanış animasyonu başlamadan yeni modal itilirse yutulabiliyor.
      const open = () => r.push(href, options);
      if (Platform.OS === 'ios') setTimeout(open, 0);
      else open();
    };
    return { ...r, push, navigate, back, switchTo };
  }, [r]);
}
