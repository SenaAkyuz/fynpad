import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { parseWidgetSnapshot, type WidgetSnapshot } from '@/lib/widgetData';

/** Widget özeti (yalnızca biçimlendirilmiş metin; kilit açıkken tutar içermez). */
export const WIDGET_STORAGE_KEY = 'moneypad.widget.v1';
export const WIDGET_NAME = 'MoneyPadSummary';

export async function readWidgetSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    return parseWidgetSnapshot(await AsyncStorage.getItem(WIDGET_STORAGE_KEY));
  } catch {
    return null;
  }
}

let lastSaved: string | null = null;

/** Özeti kaydeder ve ana ekrandaki widget'ları yeniler (değişmediyse hiçbir şey yapmaz). */
export async function saveWidgetSnapshot(s: WidgetSnapshot): Promise<void> {
  const raw = JSON.stringify(s);
  if (raw === lastSaved) return;
  await AsyncStorage.setItem(WIDGET_STORAGE_KEY, raw);
  lastSaved = raw;
  await refreshWidgets(s);
}

/**
 * Çıkışta/hesap silmede: tutar içeren özet silinir ve widget "giriş yap" durumuna döner.
 * Hata fırlatmaz (çıkış akışı bloklanmasın).
 */
export async function clearWidgetData(signedOut: WidgetSnapshot): Promise<void> {
  lastSaved = null;
  try {
    await AsyncStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(signedOut));
  } catch {
    try {
      await AsyncStorage.removeItem(WIDGET_STORAGE_KEY);
    } catch {
      // Silinemezse bile widget bir sonraki çizimde özeti doğrulayamaz → "giriş yap".
    }
  }
  await refreshWidgets(signedOut);
}

/**
 * Android: widget kütüphanesi yerel modülünü import anında ister; modül içermeyen eski
 * geliştirme istemcisinde çökmemesi için tembel ve korumalı yüklenir. iOS widget'ı
 * (App Group gerektirir) ayrı aşamada eklenecek; şimdilik iOS'ta no-op.
 */
async function refreshWidgets(s: WidgetSnapshot): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const [{ requestWidgetUpdate }, { renderSummaryWidget }] = await Promise.all([
      import('react-native-android-widget'),
      import('@/widgets/SummaryWidget'),
    ]);
    await requestWidgetUpdate({
      widgetName: WIDGET_NAME,
      renderWidget: () => renderSummaryWidget(s),
    });
  } catch {
    // Yerel modül yok (eski istemci) ya da widget eklenmemiş.
  }
}
