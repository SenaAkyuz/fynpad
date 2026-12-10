import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

/**
 * iOS App Tracking Transparency izni. Native modül yalnızca iOS build'inde var; paket üst düzeyde
 * import edilirse modülü içermeyen build'lerde (ör. eski Android dev client) açılış çöker. Bu yüzden
 * modül isteğe bağlı aranır: yoksa (Android/web/eski build) sessizce geçilir, reklamlar
 * kişiselleştirilmeden gösterilir.
 */
type TrackingModule = { requestPermissionsAsync: () => Promise<unknown> };

export async function requestTrackingPermissionIos(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const native = requireOptionalNativeModule<TrackingModule>('ExpoTrackingTransparency');
  if (!native) return;
  try {
    await native.requestPermissionsAsync();
  } catch {
    // izin sorulamadıysa reklamlar kişiselleştirilmeden devam eder
  }
}
