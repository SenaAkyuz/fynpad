import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { InsightCard } from '@/components/insights/InsightCard';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useInsights } from '@/hooks/useInsights';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';

/** Kâğıt sayfanın yatay iç boşluğu ve azami içerik genişliği (HeroScreen ile aynı). */
const SHEET_PAD = 16;
const SHEET_MAX = 600;
const GAP = 12;

/**
 * Akıllı uyarılar: bölüm başlığı (+ sayı) ve yatay, karo karo kayan renkli kartlar
 * (yeşil = olumlu, coral = uyarı, yumuşak lime = ipucu). Tek uyarıda tam genişlik kart;
 * hiç yokken yeşil tonlu tek satırlık sakin durum. useInsights ile on-demand compute.
 */
export function InsightsList() {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const { insights } = useInsights();
  const { width } = useWindowDimensions();

  const contentW = Math.min(width, SHEET_MAX) - SHEET_PAD * 2;
  const cardW = Math.min(280, Math.round(contentW * 0.8));
  const green = getTone('green', resolved === 'dark');

  return (
    <View style={styles.section}>
      <SectionTitle
        title={t('insights.strategicInsights')}
        meta={insights.length > 0 ? String(insights.length) : undefined}
      />

      {insights.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="check" size={18} color={green.fg} strokeWidth={2.2} />
          </View>
          <Text numberOfLines={1} style={[styles.emptyText, { color: colors.onSurface }]}>
            {t('insights.empty')}
          </Text>
        </View>
      ) : insights.length === 1 ? (
        <InsightCard insight={insights[0]} variant="tile" />
      ) : (
        <FlatList
          horizontal
          data={insights}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={{ width: cardW }}>
              <InsightCard insight={item} variant="tile" />
            </View>
          )}
          ItemSeparatorComponent={Separator}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + GAP}
          snapToAlignment="start"
          decelerationRate="fast"
          style={styles.bleed}
          contentContainerStyle={styles.listContent}
        />
      )}
    </View>
  );
}

function Separator() {
  return <View style={{ width: GAP }} />;
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  bleed: {
    marginHorizontal: -SHEET_PAD,
  },
  listContent: {
    paddingHorizontal: SHEET_PAD,
  },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    flex: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
  },
});
