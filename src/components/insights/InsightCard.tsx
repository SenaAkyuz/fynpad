import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Insight, InsightSeverity } from '@/types';

export type InsightCardProps = {
  insight: Insight;
  /**
   * 'card' (varsayılan): kendi beyaz yuvarlak zemini olan tekil kart.
   * 'row': zeminsiz satır — ListGroup içinde kullanılır (ayırıcıları grup çizer).
   */
  variant?: 'card' | 'row';
};

/** ListGroup içinde ayırıcının soldan girintisi (16 padding + 36 ikon + 14 boşluk). */
export const INSIGHT_ROW_INSET = 66;

/**
 * Akıllı uyarı satırı: renkli kare ikon kutusu + başlık + açıklama, action varsa sağda chevron.
 * Sol kenar vurgusu yok. Tap → ilgili ekran.
 * Severity: warning (kırmızı ton) > info / suggestion (nötr).
 */
export function InsightCard({ insight, variant = 'card' }: InsightCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();

  const palette: Record<InsightSeverity, { icon: string; tint: string }> = {
    warning: { icon: colors.tertiary, tint: colors.tertiaryContainer },
    info: { icon: colors.onSurface, tint: colors.surfaceContainer },
    suggestion: { icon: colors.onSurface, tint: colors.surfaceContainer },
  };
  const sev = palette[insight.severity];
  const hasAction = !!insight.actionTarget;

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
      style={({ pressed }) => [
        styles.row,
        variant === 'card' && [styles.card, { backgroundColor: colors.surfaceContainerLowest }],
        pressed && { backgroundColor: colors.surfaceContainerLow },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: sev.tint }]}>
        <Icon name={(insight.iconName as IconName) ?? 'activity'} size={17} color={sev.icon} />
      </View>
      <View style={styles.body}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.onSurface }]}>
          {t(insight.titleKey, insight.titleParams)}
        </Text>
        <Text style={[styles.desc, { color: colors.onSurfaceVariant }]}>
          {t(insight.descKey, insight.descParams)}
        </Text>
      </View>
      {hasAction ? <Icon name="chevron-right" size={18} color={colors.outline} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  card: {
    borderRadius: 20,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  desc: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
  },
});
