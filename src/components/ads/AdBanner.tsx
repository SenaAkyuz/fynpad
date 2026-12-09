import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '@/components/dashboard/CustomTabBar';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { AD_UNIT_IDS } from '@/lib/ads';
import { useAppStore } from '@/stores/useAppStore';
import { useIsPremium } from '@/stores/usePremiumStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Alt banner reklamı kapalı (ürün kararı, 2026-12-09: banner istenmiyor). Geçiş (interstitial)
 * ve ödüllü reklamlar etkilenmez; reklam birimi kimlikleri ve consent akışı yerinde durur.
 * Yeniden açmak için true yapmak yeterli.
 */
const BANNER_ENABLED = false;

/** Ardışık kaç hatadan sonra banner tamamen gizlenir. */
const MAX_RETRIES = 3;
/** İlk yeniden deneme gecikmesi; her denemede ikiye katlanır (4s → 8s → 16s). */
const RETRY_BASE_MS = 4000;

/**
 * Anchored adaptive banner. Sekme ekranlarında `useTabAdBand` bandında (alt menünün üstünde),
 * stack ekranlarında `AdBannerInline` ile akışın en altında.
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

/** Bandın banner'ın üstünde ve altında bıraktığı opak boşluk. */
const BAND_PAD = spacing.sm;
/** Son içerik ile alttaki krom (band ya da menü) arasındaki nefes payı. */
const CONTENT_GAP = spacing.xl;

/**
 * Sekme ekranları için alt reklam bandı + içeriğin alt boşluğu (tek kaynak).
 *
 * - Band, yüzen alt menünün hemen üstünde sabit (scroll dışında) ve opak: zemini ekranın
 *   zemin rengi, altından kayan içerik görünmez; menüyle üst üste binmez.
 * - Banner yüksekliği `onLayout` ile ölçülür. BannerAd reklam gelene kadar 0 yüksekliktedir
 *   (SDK boyutu ancak yüklenince verir); vazgeçmede/consent yokken hiç render edilmez. Bu yüzden
 *   yer yalnızca reklam gerçekten göründüğünde ayrılır, yüklenmemiş reklam için boş bant kalmaz.
 *   Bedeli: reklam gelince içeriğin sonu bir kez banner kadar uzar (görünür içerik kaymaz,
 *   yalnızca kaydırılabilir yükseklik artar).
 * - Premium'da band hiç render edilmez; boşluk yalnızca menünün ihtiyacı kadardır.
 *
 * `contentPaddingBottom` ScrollView `contentContainerStyle.paddingBottom` olarak verilir;
 * `band` ekranın kökünde ScrollView'dan SONRA render edilir (üstte dursun).
 */
export function useTabAdBand(): { contentPaddingBottom: number; band: ReactNode } {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const premium = useIsPremium();
  const [bannerHeight, setBannerHeight] = useState(0);

  const navHeight = tabBarHeight(insets.bottom);
  const bandHeight = !premium && bannerHeight > 0 ? bannerHeight + BAND_PAD * 2 : 0;

  const band = premium || !BANNER_ENABLED ? null : (
    <View
      pointerEvents="box-none"
      style={[
        styles.band,
        {
          // Opak zemin ekranın dibine kadar iner: banner ile menü arasında içerik görünmez.
          bottom: 0,
          backgroundColor: colors.background,
          paddingTop: bandHeight > 0 ? BAND_PAD : 0,
          paddingBottom: bandHeight > 0 ? BAND_PAD + navHeight : 0,
        },
      ]}
    >
      <View onLayout={(e) => setBannerHeight(Math.ceil(e.nativeEvent.layout.height))}>
        <AdBanner />
      </View>
    </View>
  );

  return { contentPaddingBottom: navHeight + bandHeight + CONTENT_GAP, band };
}

/**
 * Tab bar'ı olmayan stack ekranları için: ekranın en altında akışa dahil. `bottomInset`
 * true ise alt güvenli alan kadar boşluk bırakır (Screen'in `bottom` edge'i yoksa).
 */
export function AdBannerInline({ bottomInset = false }: { bottomInset?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingBottom: bottomInset ? insets.bottom : 0 }}>
      {BANNER_ENABLED ? <AdBanner /> : null}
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
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
