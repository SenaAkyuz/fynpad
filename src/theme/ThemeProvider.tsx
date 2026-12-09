import { createContext, useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { StatusBar } from 'expo-status-bar';

import { useAppStore, type ThemeMode } from '@/stores/useAppStore';
import {
  darkColors,
  lightColors,
  radii,
  shadows,
  spacing,
  typography,
  type ThemeColors,
} from '@/theme/tokens';

export type ResolvedMode = 'light' | 'dark';

export type Theme = {
  /** Kullanıcının seçimi: 'light' | 'dark' */
  mode: ThemeMode;
  /** uygulanan tema (mode ile aynı; system-follow kaldırıldı) */
  resolved: ResolvedMode;
  colors: ThemeColors;
  typography: typeof typography;
  spacing: typeof spacing;
  radii: typeof radii;
  shadows: typeof shadows;
  setMode: (mode: ThemeMode) => void;
};

export const ThemeContext = createContext<Theme | null>(null);

/**
 * Android sistem gezinme çubuğunun düğmelerini uygulama temasına uydurur. Edge-to-edge'de RN
 * düğme rengini yalnızca açılışta SİSTEM temasından ayarlar; uygulama içi koyu temada çubuk
 * açık kalıyordu. Native modül eski build'lerde yoksa sessizce atlanır (çökme olmaz).
 */
function useNavigationBarTheme(resolved: ResolvedMode) {
  useEffect(() => {
    if (Platform.OS !== 'android' || !requireOptionalNativeModule('ExpoNavigationBar')) return;
    void import('expo-navigation-bar')
      .then((NavigationBar) => NavigationBar.setButtonStyleAsync(resolved === 'dark' ? 'light' : 'dark'))
      .catch(() => undefined);
  }, [resolved]);
}

/**
 * Android native diyalogları (tarih seçici) values-night kaynaklarını sistem temasından okur.
 * Uygulamanın gece modunu seçili temaya sabitleyerek diyalog renkleri uygulama temasını izler.
 * Uygulamada sistem-takip modu yok (yalnız açık/koyu); iOS'ta seçici themeVariant ile zaten uyumlu.
 */
function useNativeColorScheme(resolved: ResolvedMode) {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    Appearance.setColorScheme(resolved);
  }, [resolved]);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const mode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);

  const resolved: ResolvedMode = mode;
  useNavigationBarTheme(resolved);
  useNativeColorScheme(resolved);

  const value = useMemo<Theme>(
    () => ({
      mode,
      resolved,
      colors: resolved === 'dark' ? darkColors : lightColors,
      typography,
      spacing,
      radii,
      shadows,
      setMode: setThemeMode,
    }),
    [mode, resolved, setThemeMode]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}
