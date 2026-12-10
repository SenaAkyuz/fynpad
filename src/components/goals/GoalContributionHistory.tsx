import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useGoalContributions } from '@/hooks/useGoals';
import { formatAbsoluteDate } from '@/lib/format';
import type { GoalContribution } from '@/lib/goals';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

const INITIAL_ROWS = 5;

/**
 * Hedefin katkı geçmişi (0018). Eski sürümden gelen tutar değişiklikleri "Düzenleme",
 * geçiş anındaki tutar "Başlangıç tutarı" olarak görünür. Geçmiş yoksa hiç çizilmez.
 */
export function GoalContributionHistory({
  goalId,
  currency,
  locale,
}: {
  goalId: string;
  currency: Currency;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { data: items = [] } = useGoalContributions(goalId);
  const [expanded, setExpanded] = useState(false);
  if (items.length === 0) return null;

  const shown = expanded ? items : items.slice(0, INITIAL_ROWS);
  return (
    <View style={styles.wrap}>
      <ListGroup
        title={t('goals.history.title')}
        titleVariant="small"
        fill="paper"
        inset={spacing.lg + 36 + spacing.md}
      >
        {shown.map((c) => (
          <Row key={c.id} item={c} currency={currency} locale={locale} />
        ))}
      </ListGroup>
      {items.length > INITIAL_ROWS ? (
        <MotionPressable scaleTo={PRESS_SCALE.row}
          accessibilityRole="button"
          onPress={() => setExpanded((v) => !v)}
          hitSlop={6}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        >
          <Text variant="labelMd" style={{ color: colors.onSurfaceVariant }}>
            {expanded
              ? t('goals.history.showLess')
              : t('goals.history.showAll', { count: items.length })}
          </Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

function Row({
  item,
  currency,
  locale,
}: {
  item: GoalContribution;
  currency: Currency;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const positive = item.amount >= 0;
  const label =
    item.note ??
    (item.kind === 'initial'
      ? t('goals.history.initial')
      : item.kind === 'adjustment'
        ? t('goals.history.adjustment')
        : t(positive ? 'goals.history.added' : 'goals.history.withdrawn'));
  const date = formatAbsoluteDate(item.contributedOn, locale);

  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}, ${date}`}>
      <CategoryIcon
        icon={positive ? 'arrow-up' : 'arrow-down'}
        tone="neutral"
        size={36}
      />
      <View style={styles.text}>
        <Text variant="labelMd" numberOfLines={1} style={styles.title}>
          {label}
        </Text>
        <Text variant="labelSm" color="onSurfaceVariant">
          {date}
        </Text>
      </View>
      <AmountText
        amount={item.amount}
        signed
        currency={currency}
        locale={locale}
        size={15}
        weight="600"
        color={positive ? colors.secondary : colors.onSurface}
        dimColor={colors.onSurfaceVariant}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    minHeight: 56,
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15 },
  more: { alignSelf: 'center', paddingVertical: 6 },
  pressed: { opacity: 0.6 },
});
