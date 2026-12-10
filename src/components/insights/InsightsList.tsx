import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { INSIGHT_ROW_INSET, InsightCard } from '@/components/insights/InsightCard';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useInsights } from '@/hooks/useInsights';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Akıllı uyarılar: bölüm başlığı (sayı rozeti yok) ve beyaz grupta kompakt satırlar — az içerik
 * büyük karta şişirilmez. Hiç uyarı yokken aynı grupta tek sakin satır (yeşil onay).
 * useInsights ile on-demand compute.
 */
export function InsightsList() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { insights } = useInsights();

  return (
    <ListGroup title={t('insights.strategicInsights')} inset={INSIGHT_ROW_INSET}>
      {insights.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="check" size={18} color={colors.secondary} strokeWidth={2.4} />
          <Text numberOfLines={2} style={[styles.emptyText, { color: colors.onSurfaceVariant }]}>
            {t('insights.empty')}
          </Text>
        </View>
      ) : (
        insights.map((insight) => <InsightCard key={insight.id} insight={insight} />)
      )}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: spacing.lg,
  },
  emptyText: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 15,
    lineHeight: 20,
  },
});
