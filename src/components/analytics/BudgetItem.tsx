import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatCurrency } from '@/lib/format';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { BudgetStatus, Category, Locale } from '@/types';

export type BudgetItemProps = {
  status: BudgetStatus;
  category?: Category;
  locale: Locale;
  onPress: () => void;
};

/**
 * Bütçe kartı: yuvarlak nötr ikon + ad, "harcanan / limit" (harcanan koyu), ince ilerleme
 * çubuğu (mürekkep; aşılınca kırmızı), altında "X kaldı" (yeşil) ya da "X aşıldı" rozeti.
 * Tap → düzenleme.
 */
export function BudgetItem({ status, category, locale, onPress }: BudgetItemProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { budget, spent, remaining, percent, isOver, overAmount } = status;

  const name = category ? t(category.name) : t('dashboard.categories.other');
  const fillColor = isOver ? colors.tertiary : colors.onSurface;

  // "₺3.420 / ₺5.000": çeviri metni korunur, yalnızca harcanan kısım koyu/kalın çizilir.
  const spentText = formatCurrency(spent, budget.currency, locale);
  const full = t('analytics.budgetItem.spentOf', {
    spent: spentText,
    total: formatCurrency(budget.amount, budget.currency, locale),
  });
  const idx = full.indexOf(spentText);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <View style={[styles.iconBox, { backgroundColor: colors.surfaceContainer }]}>
          <Icon name={(category?.icon as IconName) ?? 'more-horizontal'} size={17} color={colors.onSurface} />
        </View>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
          {name}
        </Text>
        <Text numberOfLines={1} style={[styles.amounts, { color: colors.onSurfaceVariant }]}>
          {idx >= 0 ? (
            <>
              {full.slice(0, idx)}
              <Text style={[styles.spent, { color: colors.onSurface }]}>{spentText}</Text>
              {full.slice(idx + spentText.length)}
            </>
          ) : (
            full
          )}
        </Text>
      </View>

      <View style={[styles.track, { backgroundColor: colors.surfaceContainer }]}>
        <View style={[styles.fill, { width: `${Math.min(percent, 100)}%`, backgroundColor: fillColor }]} />
      </View>

      <View style={styles.footer}>
        {isOver ? (
          <View style={[styles.badge, { backgroundColor: colors.tertiaryContainer }]}>
            <Text style={[styles.overText, { color: colors.tertiary }]}>
              {t('analytics.budgetItem.overBy', {
                amount: formatCurrency(overAmount, budget.currency, locale),
              })}
            </Text>
          </View>
        ) : (
          <Text style={[styles.remaining, { color: colors.secondary }]}>
            {t('analytics.budgetItem.remaining', {
              amount: formatCurrency(remaining, budget.currency, locale),
            })}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    borderRadius: 20,
    gap: 10,
  },
  pressed: {
    opacity: 0.8,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flex: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  amounts: {
    flexShrink: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 14,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  spent: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  track: {
    height: 6,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  footer: {
    flexDirection: 'row',
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  overText: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 17,
  },
  remaining: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 17,
  },
});
