import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { InfoButton } from '@/components/ui/InfoButton';
import { Text } from '@/components/ui/Text';
import { lightColors } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Mürekkep zemin üstünde olumlu (gelir) ve olumsuz (gider/aşım) tonları; hero her iki temada koyu. */
// Hero her iki temada koyu: tonlar tema token'ından (iki temada aynı değer).
export const ON_INK_POSITIVE = lightColors.onHeroPositive;
export const ON_INK_NEGATIVE = lightColors.onHeroNegative;

export type HeroStatTileProps = {
  label: string;
  /** Etiketin solundaki küçük renk noktası (grafik lejantı görevi görür). */
  dotColor?: string;
  children: ReactNode;
  /** Değerin altındaki isteğe bağlı satır (ör. ince ilerleme çubuğu). */
  footer?: ReactNode;
  /** Etiketin yanındaki kavram açıklaması (i); verilirse InfoButton çizilir. */
  info?: string;
  /** (i) sayfasının başlığı; dar karoda kısa etiket kullanıldığında tam kavram adı. */
  infoTitle?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Analiz hero'sundaki kompakt istatistik karosu (heroContainer zemin, r20). Satır içinde
 * `flexBasis` ile dizilir: dar ekranda (<~330pt içerik) 2 + 1 olarak sarılır, üçüncü karo tam genişlik.
 */
export function HeroStatTile({ label, dotColor, children, footer, info, infoTitle, style }: HeroStatTileProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.heroContainer }, style]}>
      <View style={styles.head}>
        {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
        <Text style={[styles.label, { color: colors.onHeroVariant }]} numberOfLines={1}>
          {label}
        </Text>
        {info ? (
          // Negatif dikey boşluk: ikon kutusu etiket satırını uzatmaz, karolar hizalı kalır.
          <InfoButton title={infoTitle ?? label} body={info} size={13} color={colors.onHeroVariant} style={styles.info} />
        ) : null}
      </View>
      {children}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    flexBasis: 96,
    minWidth: 96,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 20,
    gap: 6,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  info: { marginVertical: -2.5, marginLeft: -2 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    flexShrink: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 12,
    lineHeight: 16,
  },
});
