import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { AD_UNIT_IDS } from '@/lib/ads';
import { useAppStore } from '@/stores/useAppStore';
import { useIsPremium } from '@/stores/usePremiumStore';

/** Ardışık kaç hatadan sonra banner tamamen gizlenir. */
const MAX_RETRIES = 3;
/** İlk yeniden deneme gecikmesi; her denemede ikiye katlanır (4s → 8s → 16s). */
const RETRY_BASE_MS = 4000;

/**
 * Anchored adaptive banner. Dashboard ve Analiz ekranlarının altında, tab bar'ın üstünde.
 * Web'de (react-native-google-mobile-ads web'i desteklemez) render etmez.
 * Reklam SDK'sı native tarafta patlarsa (ör. modül eksik) ErrorBoundary sessizce yutar —
 * uygulamanın geri kalanı etkilenmez.
 */
export function AdBanner() {
  return (
    <ErrorBoundary fallback={null}>
      <AdBannerInner />
    </ErrorBoundary>
  );
}

/**
 * Tab ekranları için: tab bar'ın üstünde sabit (scroll dışında). İçeriğin banner'ın altında
 * kalmaması için ScrollView `paddingBottom`'u ≥ 190 olmalı (bkz. dashboard).
 */
export function AdBannerDock() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.dock, { bottom: insets.bottom + 80 }]} pointerEvents="box-none">
      <AdBanner />
    </View>
  );
}

/**
 * Tab bar'ı olmayan stack ekranları için: ekranın en altında akışa dahil. `bottomInset`
 * true ise alt güvenli alan kadar boşluk bırakır (Screen'in `bottom` edge'i yoksa).
 */
export function AdBannerInline({ bottomInset = false }: { bottomInset?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingBottom: bottomInset ? insets.bottom : 0 }}>
      <AdBanner />
    </View>
  );
}

function AdBannerInner() {
  // UMP consent kapısı: canRequestAds true olup SDK init edilene kadar (bkz. _layout.tsx +
  // lib/adsConsent.ts) banner HİÇ render edilmez → consent tamamlanmadan reklam isteği çıkmaz.
  const adsAllowed = useAppStore((s) => s.adsAllowed);
  // Premium: tamamen reklamsız.
  const premium = useIsPremium();
  // BannerAd'in load() metodu yok — yeni istek ancak remount ile tetiklenir. Bu yüzden key
  // olarak yalnızca ARTAN bir sayaç kullanılır; sıfırlanırsa remount döngüsü oluşur.
  const [retryKey, setRetryKey] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  // Ardışık hata sayısı — başarılı yüklemede sıfırlanır. State değil ref: render tetiklememeli.
  const failCount = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  // Birim ID'si boşsa (ör. iOS birimleri henüz girilmedi) bu platformda banner kapalı.
  if (Platform.OS === 'web' || gaveUp || !adsAllowed || premium || !AD_UNIT_IDS.banner) {
    return null;
  }

  // Tek bir geçici hata (ör. ERROR_CODE_NETWORK_ERROR) banner'ı oturum boyunca kapatmamalı:
  // backoff ile yeniden dene, ancak ısrarlı hatada (izin/yapılandırma) vazgeç ki sonsuz
  // istek döngüsüne girilmesin.
  const onFailedToLoad = () => {
    failCount.current += 1;
    if (failCount.current > MAX_RETRIES) {
      setGaveUp(true);
      return;
    }
    timer.current = setTimeout(
      () => setRetryKey((key) => key + 1),
      RETRY_BASE_MS * 2 ** (failCount.current - 1)
    );
  };

  return (
    <View style={styles.container}>
      {/* requestOptions verilmez: UMP doğru kurulduğunda SDK, kişiselleştirme kararını consent
          durumuna göre KENDİSİ uygular. Elle requestNonPersonalizedAdsOnly vermek bunu ezerdi. */}
      <BannerAd
        key={retryKey}
        unitId={AD_UNIT_IDS.banner}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdLoaded={() => {
          failCount.current = 0;
        }}
        onAdFailedToLoad={onFailedToLoad}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
