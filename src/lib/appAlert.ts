import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/**
 * Uygulamanın onay/uyarı penceresi — `Alert.alert` ile birebir aynı imza ve davranış.
 * - iOS: sistemin kendi uyarısı (UIAlertController) aynen kullanılır.
 * - Android: sistem diyaloğu uygulamanın tasarımına uymuyordu (gri Material kutu); aynı başlık,
 *   mesaj ve butonlar AlertHost'ta temalı bir pencerede çizilir. Buton geri çağrıları değişmez.
 */
export type AppAlertRequest = {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AlertOptions;
};

type Listener = (queue: AppAlertRequest[]) => void;

let queue: AppAlertRequest[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
let hostMounted = 0;

function emit() {
  for (const l of listeners) l(queue);
}

export function appAlert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
  // Host henüz yoksa (çok erken çağrı) ya da iOS: sistem uyarısı — hiçbir onay kaybolmaz.
  if (Platform.OS !== 'android' || hostMounted === 0) {
    Alert.alert(title, message, buttons, options);
    return;
  }
  queue = [
    ...queue,
    {
      id: nextId++,
      title,
      message,
      buttons: buttons && buttons.length > 0 ? buttons : [],
      options,
    },
  ];
  emit();
}

/** AlertHost: kuyruğu dinler. */
export function subscribeAlerts(listener: Listener): () => void {
  listeners.add(listener);
  hostMounted += 1;
  listener(queue);
  return () => {
    listeners.delete(listener);
    hostMounted -= 1;
  };
}

/** Ekrandaki pencereyi kuyruktan çıkarır (buton ya da geri tuşu sonrası). */
export function dismissAlert(id: number): void {
  queue = queue.filter((a) => a.id !== id);
  emit();
}
