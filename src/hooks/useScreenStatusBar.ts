import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect } from 'react';

import { useTheme } from '@/theme/useTheme';

/**
 * Koyu zeminli ekranlar için durum çubuğu stili. Ekran odaktayken verilen stili uygular,
 * odaktan çıkınca temanın varsayılanına döner. <StatusBar> bileşeni yerine bunu kullan:
 * stack/sekmelerde mount'ta kalan ekranların bileşenleri birbirini ezip açık ekranlarda
 * beyaz saat/pil ikonu bırakıyordu.
 */
// Son stili kimin koyduğunu izler: sekme geçişinde yeni ekranın focus'u, eski ekranın blur
// temizliğinden ÖNCE çalışabiliyor; eski ekran yalnızca hâlâ "sahip"se varsayılana döner.
let owner = 0;
let seq = 0;

export function useScreenStatusBar(style: 'light' | 'dark') {
  const { resolved } = useTheme();
  const fallback = resolved === 'dark' ? 'light' : 'dark';
  useFocusEffect(
    useCallback(() => {
      const id = ++seq;
      owner = id;
      setStatusBarStyle(style, true);
      return () => {
        if (owner === id) {
          owner = 0;
          setStatusBarStyle(fallback, true);
        }
      };
    }, [style, fallback])
  );
}

/** Route olmayan katmanlar (ör. kilit ekranı) için: mount'ta uygula, unmount'ta geri al. */
export function useOverlayStatusBar(style: 'light' | 'dark') {
  const { resolved } = useTheme();
  const fallback = resolved === 'dark' ? 'light' : 'dark';
  useEffect(() => {
    const id = ++seq;
    owner = id;
    setStatusBarStyle(style, true);
    return () => {
      if (owner === id) {
        owner = 0;
        setStatusBarStyle(fallback, true);
      }
    };
  }, [style, fallback]);
}
