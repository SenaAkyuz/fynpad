import 'expo-router/entry';

import { Platform } from 'react-native';

// Android ana ekran widget'ının arka plan görevi. Kütüphane yerel modülünü import anında
// istediği için korumalı yüklenir: modülü içermeyen eski geliştirme istemcisi çökmez.
if (Platform.OS === 'android') {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { registerWidgetTaskHandler } = require('react-native-android-widget');
    const { widgetTaskHandler } = require('./src/widgets/taskHandler');
    /* eslint-enable @typescript-eslint/no-require-imports */
    registerWidgetTaskHandler(widgetTaskHandler);
  } catch {
    // Widget desteği bu derlemede yok.
  }
}
