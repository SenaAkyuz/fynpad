import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useGoalInsights } from '@/hooks/useInsights';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Insight } from '@/types';

/**
 * Birikim önerileri bölümü (Part 14 ek, Design B). Yalnızca hedef/birikim ilişkili deterministik
 * insight'lar; beyaz grup içinde satırlar. Hiç insight yoksa bölüm hiç render edilmez.
 */
export function SavingsInsightsSection() {
  const { t } = useTranslation();
  const { insights } = useGoalInsights();

  if (insights.length === 0) return null;

  return (
    <ListGroup title={t('goals.savingsInsights.title')} inset={spacing.lg + 36 + 14} style={styles.section}>
      {insights.map((insight) => (
        <InsightRow key={insight.id} insight={insight} />
      ))}
    </ListGroup>
  );
}

/** InsightCard ile aynı davranış (actionTarget varsa dokununca ilgili ekrana gider), satır görünümü. */
function InsightRow({ insight }: { insight: Insight }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const hasAction = !!insight.actionTarget;
  const warning = insight.severity === 'warning';

  const onPress = () => {
    if (insight.actionTarget) {
      router.push(insight.actionTarget as never);
    }
  };

  return (
    <Pressable
      accessibilityRole={hasAction ? 'button' : undefined}
      disabled={!hasAction}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceContainer }]}
    >
      <View
        style={[
          styles.tile,
          {
            backgroundColor: warning ? colors.tertiaryContainer : colors.surfaceContainer,
          },
        ]}
      >
        <Icon
          name={(insight.iconName as IconName) ?? 'activity'}
          size={17}
          color={warning ? colors.tertiary : colors.onSurface}
          strokeWidth={1.9}
        />
      </View>
      <View style={styles.body}>
        <Text variant="bodyMd" style={styles.title} numberOfLines={2}>
          {t(insight.titleKey, insight.titleParams)}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.desc}>
          {t(insight.descKey, insight.descParams)}
        </Text>
      </View>
      {hasAction ? <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: 'Geist_500Medium', fontWeight: '500' },
  desc: { fontSize: 13, lineHeight: 18 },
});
