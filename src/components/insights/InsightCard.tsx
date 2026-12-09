import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { getTone, type ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Insight } from '@/types';
import { useRouter } from '@/lib/navigation';

export type InsightCardProps = {
  insight: Insight;
  /**
   * 'card' (varsayılan): kendi beyaz yuvarlak zemini olan tekil kart.
   * 'row': zeminsiz satır — ListGroup içinde kullanılır (ayırıcıları grup çizer).
   * 'tile': yatay kaydırmalı karo — öneme göre renkli zemin, ikon, kalın kısa başlık + tek kısa satır.
   */
  variant?: 'card' | 'row' | 'tile';
};

/** ListGroup içinde ayırıcının soldan girintisi (16 padding + 36 ikon + 14 boşluk). */
export const INSIGHT_ROW_INSET = 66;

/** Anlam tonu: yeşil = olumlu, coral = uyarı/dikkat, sky = öneri/ipucu (nötr görünür). */
export function insightTone(insight: Insight): ToneName {
  switch (insight.kind) {
    case 'budget_exceeded':
    case 'above_average_spending':
    case 'goal_deadline':
      return 'coral';
    case 'subscription_review':
    case 'required_monthly_savings':
      return 'sky';
    case 'monthly_savings_check':
      return insight.severity === 'warning' ? 'coral' : 'green';
    default:
      return insight.severity === 'warning' ? 'coral' : insight.severity === 'suggestion' ? 'sky' : 'green';
  }
}

/** Uzun açıklama yerine karo için tek kısa satır (aynı parametrelerden). */
function shortLine(insight: Insight, t: TFunction): string {
  const p = insight.descParams ?? {};
  switch (insight.kind) {
    case 'budget_exceeded':
      return t('insights.short.budgetExceeded', { ...p, defaultValue: '{{amount}} fazla' });
    case 'above_average_spending':
      return t('insights.short.aboveAverage', { ...p, defaultValue: 'Ortalamanın %{{pct}} üstünde' });
    case 'subscription_review':
      return t('insights.short.subscriptionReview', { ...p, defaultValue: '{{months}} aydır aktif' });
    case 'goal_deadline':
      return t('insights.short.goalDeadline', { ...p, defaultValue: '{{days}} gün kaldı · %{{percent}}' });
    case 'required_monthly_savings':
      return t('insights.short.requiredMonthlySavings', { ...p, defaultValue: 'Ayda {{amount}}' });
    case 'monthly_savings_check':
      return t('insights.short.monthlySavingsCheck', { ...p, defaultValue: '{{actual}} / {{required}}' });
    default:
      return t(insight.descKey, p);
  }
}

/**
 * Akıllı uyarı satırı (Analytics.dc.html): 36pt kare ikon karosu (r10) + başlık + açıklama, action
 * varsa sağda chevron. Uyarı (warning) karosu açık kırmızı zemin + kırmızı ikon; diğerleri nötr
 * (#EDEEF0 zemin + mürekkep ikon). Tap → ilgili ekran.
 */
export function InsightCard({ insight, variant = 'card' }: InsightCardProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const router = useRouter();

  const hasAction = !!insight.actionTarget;
  const warning = insight.severity === 'warning';

  const onPress = () => {
    if (insight.actionTarget) {
      router.push(insight.actionTarget as never);
    }
  };

  if (variant === 'tile') {
    // Kart nötr (pastel tint yok); renk yalnızca anlam taşır: uyarı kırmızı, olumlu yeşil satır.
    const tone = getTone(insightTone(insight), resolved === 'dark');
    const iconColor = tone.name === 'coral' ? tone.fg : colors.onSurface;
    const positive = tone.name === 'green' && insight.kind === 'monthly_savings_check';
    const lineColor = tone.name === 'coral' || positive ? tone.fg : colors.onSurfaceVariant;
    return (
      <Pressable
        accessibilityRole={hasAction ? 'button' : undefined}
        accessibilityHint={hasAction && insight.actionLabelKey ? t(insight.actionLabelKey) : undefined}
        disabled={!hasAction}
        onPress={onPress}
        style={({ pressed }) => [
          styles.tileCard,
          { backgroundColor: colors.surfaceContainerLowest },
          pressed && styles.tilePressed,
        ]}
      >
        <View style={styles.tileTop}>
          <View style={[styles.tileIcon, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name={(insight.iconName ?? 'activity') as IconName} size={18} color={iconColor} strokeWidth={2} />
          </View>
          {hasAction ? (
            <View style={[styles.tileArrow, { backgroundColor: colors.surfaceContainer }]}>
              <Icon name="arrow-up-right" size={15} color={colors.onSurface} strokeWidth={2} />
            </View>
          ) : null}
        </View>
        <View style={styles.tileSpacer} />
        <Text numberOfLines={2} style={[styles.tileTitle, { color: colors.onSurface }]}>
          {t(insight.titleKey, insight.titleParams)}
        </Text>
        <Text numberOfLines={1} style={[styles.tileLine, { color: lineColor }]}>
          {shortLine(insight, t)}
        </Text>
      </Pressable>
    );
  }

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
      <View
        style={[
          styles.tile,
          { backgroundColor: warning ? colors.tertiaryContainer : colors.surfaceContainer },
        ]}
      >
        <Icon
          name={(insight.iconName ?? 'activity') as IconName}
          size={17}
          color={warning ? colors.tertiary : colors.onSurface}
          strokeWidth={1.9}
        />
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
  tileCard: {
    padding: 16,
    borderRadius: 24,
    gap: 4,
  },
  tilePressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileSpacer: {
    flexGrow: 1,
    minHeight: 16,
  },
  tileTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  tileLine: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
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
  tile: {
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
