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

/** iOS: uygulama ile WidgetKit eklentisinin paylaştığı App Group (app.json ile aynı). */
export const IOS_APP_GROUP = 'group.com.ordino.fynpad';

/**
 * Widget'ları yeniler. Yerel modüller tembel ve korumalı yüklenir: modül içermeyen eski
 * geliştirme istemcisi çökmez.
 *  - Android: react-native-android-widget ile doğrudan yeniden çizilir.
 *  - iOS: özet App Group'a (UserDefaults) yazılır, WidgetKit zaman çizelgesi yeniden yüklenir.
 */
async function refreshWidgets(s: WidgetSnapshot): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      const [{ requestWidgetUpdate }, { renderSummaryWidget }] = await Promise.all([
        import('react-native-android-widget'),
        import('@/widgets/SummaryWidget'),
      ]);
      await requestWidgetUpdate({
        widgetName: WIDGET_NAME,
        renderWidget: () => renderSummaryWidget(s),
      });
    } else if (Platform.OS === 'ios') {
      const { ExtensionStorage } = await import('@bacons/apple-targets');
      new ExtensionStorage(IOS_APP_GROUP).set(WIDGET_STORAGE_KEY, JSON.stringify(s));
      ExtensionStorage.reloadWidget(WIDGET_NAME);
    }
  } catch {
    // Yerel modül yok (eski istemci) ya da widget eklenmemiş.
  }
}
