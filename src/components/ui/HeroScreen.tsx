import type { ReactElement, ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { useTheme } from '@/theme/useTheme';

export const HERO_SHEET_RADIUS = 28;
const MAX_WIDTH = 600;

export type HeroScreenProps = {
  /** Koyu (mürekkep) üst alanın içeriği. Durum çubuğunun altına uzanır; yatay 20 boşluk verilir. */
  hero: ReactNode;
  /** Kâğıt sayfa içeriği (bölümler). Yatay 16 boşluk, bölümler arası `gap`. */
  children: ReactNode;
  /** Kaydırmanın dışında, sabit duran katman (ör. AdBanner). */
  overlay?: ReactNode;
  /**
   * Sayfa sonu boşluğu. Sekme ekranları `useTabAdBand().contentPaddingBottom` verir (menü +
   * ölçülen reklam bandı). Varsayılan: max(190, inset+170).
   */
  bottomPadding?: number;
  gap?: number;
  refreshControl?: ReactElement<RefreshControlProps>;
};

/**
 * Sekme ekranı iskeleti (ana sayfa dili): koyu hero + üstü yuvarlak, tutamaklı kâğıt sayfa.
 * Durum çubuğu odaktayken açık; arkasında her zaman koyu şerit durur. iOS bounce'ta üstte
 * kâğıt rengi görünmez.
 */
export function HeroScreen({ hero, children, overlay, bottomPadding, gap = 26, refreshControl }: HeroScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useScreenStatusBar('light');

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomPadding ?? Math.max(190, insets.bottom + 170) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <View style={[styles.hero, { backgroundColor: colors.hero, paddingTop: insets.top }]}>
          <View style={[styles.overscroll, { backgroundColor: colors.hero }]} pointerEvents="none" />
          <OfflineBanner />
          <View style={styles.heroInner}>{hero}</View>
        </View>

        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.grabber, { backgroundColor: colors.outlineVariant }]} />
          <View style={[styles.sheetInner, { gap }]}>{children}</View>
        </View>
      </ScrollView>

      <View pointerEvents="none" style={[styles.statusStrip, { height: insets.top, backgroundColor: colors.hero }]} />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0 },
  hero: { paddingBottom: 22 + HERO_SHEET_RADIUS },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  heroInner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8 },
  sheet: {
    flexGrow: 1,
    marginTop: -HERO_SHEET_RADIUS,
    borderTopLeftRadius: HERO_SHEET_RADIUS,
    borderTopRightRadius: HERO_SHEET_RADIUS,
    paddingTop: 10,
  },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center' },
  sheetInner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 22 },
});
