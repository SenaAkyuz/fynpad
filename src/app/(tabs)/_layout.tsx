import { Tabs } from 'expo-router';

import { CustomTabBar } from '@/components/dashboard/CustomTabBar';
import { useTheme } from '@/theme/useTheme';

/**
 * Sekme iskeleti: Panel · Analiz · [+Ekle] · Hedefler · Ayarlar. Alt menü yüzen koyu hap
 * (CustomTabBar). Sekmeler arası kısa çapraz geçiş; zemin temanın kâğıt rengi (flaş olmasın).
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="dashboard" />
      <Tabs.Screen name="analytics" />
      <Tabs.Screen name="goals" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
