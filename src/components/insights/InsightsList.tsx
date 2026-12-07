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
 * Akıllı uyarılar bölümü (Part 9): başlık + tek beyaz grup içinde uyarı satırları.
 * Boşken tek satırlık sakin durum. Insight'lar useInsights ile on-demand compute (auto-dismiss).
 */
export function InsightsList() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { insights } = useInsights();

  return (
    <ListGroup title={t('insights.strategicInsights')} inset={INSIGHT_ROW_INSET}>
      {insights.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="check" size={17} color={colors.secondary} strokeWidth={2.2} />
          </View>
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.emptyText}>
            {t('insights.empty')}
          </Text>
        </View>
      ) : (
        insights.map((insight) => <InsightCard key={insight.id} insight={insight} variant="row" />)
      )}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  emptyIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    flex: 1,
  },
});
