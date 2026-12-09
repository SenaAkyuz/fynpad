import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/theme/useTheme';

/**
 * Sekme ekranlarındaki "koyu hero + kâğıt sayfa" düzeninin davranışı. Kâğıt sayfa gerçek bir
 * sayfa gibi davranır: yukarı kaydırınca hero içeriği yavaşça geri çekilip solar, sayfa onun
 * üstüne biner; hero ile tam açık sayfa arasındaki kaydırma iki durağa oturur (snap), sonrası
 * serbest kaydırmadır. Tutamaç bir butondur: dokununca sayfa açılır / kapanır.
 *
 * Kaydırma UI thread'de işlenir (scroll handler + animated style); React yalnızca sayfa
 * açık/kapalı eşiğini geçtiğinde render olur (tutamacın erişilebilirlik etiketi için).
 * Azaltılmış hareket açıkken paralaks ve solma yok; sayfa yine düz kayar.
 */
export function useCollapsingSheet({ topInset, sheetRadius }: { topInset: number; sheetRadius: number }) {
  const reduced = useReducedMotion();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  const heroH = useSharedValue(0);
  const openAt = useSharedValue(0);
  // Snap noktası yalnızca hero yüksekliği değişince güncellenir.
  const [expandedAt, setExpandedAt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  // Kısa içerikte de sayfa en üste açılabilsin: kâğıt en az görünür alan kadar uzun.
  const [viewportH, setViewportH] = useState(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });

  useAnimatedReaction(
    () => openAt.get() > 0 && scrollY.get() >= openAt.get() / 2,
    (now, prev) => {
      if (prev !== null && now !== prev) scheduleOnRN(setExpanded, now);
    }
  );

  const onHeroLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      // Sayfanın üst kenarı durum çubuğu şeridinin hemen altına geldiğinde "tam açık".
      const at = Math.max(0, Math.round(h - sheetRadius - topInset));
      heroH.set(h);
      openAt.set(at);
      setExpandedAt(at);
    },
    [heroH, openAt, sheetRadius, topInset]
  );

  const heroContentStyle = useAnimatedStyle(() => {
    const h = heroH.get();
    if (reduced || h <= 0) return { opacity: 1, transform: [{ translateY: 0 }] };
    const y = Math.max(0, scrollY.get());
    return {
      opacity: interpolate(y, [0, h * 0.7], [1, 0], Extrapolation.CLAMP),
      // İçerik kaydırmanın yarı hızında kalır: sayfa onu geçip üstüne biner.
      transform: [{ translateY: Math.min(y, h) * 0.5 }],
    };
  });

  const toggle = useCallback(() => {
    if (expandedAt <= 0) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    scrollRef.current?.scrollTo({ y: expanded ? 0 : expandedAt, animated: true });
  }, [expanded, expandedAt, scrollRef]);

  const onViewportLayout = useCallback((e: LayoutChangeEvent) => {
    setViewportH(Math.round(e.nativeEvent.layout.height));
  }, []);

  const sheetMinHeight = viewportH > 0 ? { minHeight: viewportH - topInset } : undefined;

  const scrollProps = {
    ref: scrollRef,
    onLayout: onViewportLayout,
    onScroll,
    scrollEventThrottle: 16,
    snapToOffsets: expandedAt > 0 ? [0, expandedAt] : undefined,
    snapToStart: true,
    snapToEnd: false,
    decelerationRate: 'normal' as const,
  };

  return { scrollProps, onHeroLayout, heroContentStyle, sheetMinHeight, toggle, expanded };
}

/** Kâğıt sayfanın tutamacı: dokunulabilir alan ≥44pt (25 + hitSlop 20); sayfayı açar / kapatır. */
export function SheetHandle({ onPress, expanded }: { onPress: () => void; expanded: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(expanded ? 'common.collapseSheet' : 'common.expandSheet')}
      accessibilityState={{ expanded }}
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 48, right: 48 }}
      style={({ pressed }) => [styles.hit, pressed && styles.pressed]}
    >
      <View style={[styles.handle, { backgroundColor: colors.outlineVariant }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 24 },
  handle: { width: 36, height: 5, borderRadius: 3 },
  pressed: { opacity: 0.5 },
});
