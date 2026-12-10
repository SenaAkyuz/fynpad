import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ServiceIcon } from '@/components/subscriptions/ServiceIconPicker';
import { AmountText } from '@/components/ui/AmountText';
import { Text } from '@/components/ui/Text';
import { formatRelativeFuture } from '@/lib/format';
import { nextRenewalDate } from '@/lib/subscriptions';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale, Subscription } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type SubscriptionItemProps = {
  subscription: Subscription;
  locale: Locale;
  onPress: () => void;
};

/**
 * Abonelik satırı (ListGroup içinde): sol marka logosu + servis/plan, sağ aylık ücret + sonraki yenilenme.
 * Aylık ücret: monthly→amount, yearly→amount/12 ("/ay" eki ile aylık eşdeğer; brief "aylık ücret").
 */
export function SubscriptionItem({ subscription, locale, onPress }: SubscriptionItemProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const monthlyEquivalent =
    subscription.frequency === 'monthly' ? subscription.amount : subscription.amount / 12;
  const renewal = nextRenewalDate(subscription);

  return (
    <MotionPressable scaleTo={PRESS_SCALE.row}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceContainer }]}
    >
      <ServiceIcon iconKey={subscription.iconKey} size={44} />
      <View style={styles.texts}>
        <Text variant="labelMd" style={styles.name} numberOfLines={1}>
          {subscription.serviceName}
        </Text>
        {subscription.planName ? (
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.plan} numberOfLines={1}>
            {subscription.planName}
          </Text>
        ) : null}
      </View>

      <View style={styles.right}>
        <View style={styles.amountRow}>
          <AmountText amount={monthlyEquivalent} currency={subscription.currency} locale={locale} size={15} />
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.perMonth}>
            {t('subscriptions.perMonth')}
          </Text>
        </View>
        {renewal ? (
          <Text variant="labelSm" color="onSurfaceVariant" style={styles.next} numberOfLines={1}>
            {t('subscriptions.nextShort')}: {formatRelativeFuture(renewal, locale)}
          </Text>
        ) : null}
      </View>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontSize: 15,
    lineHeight: 20,
  },
  plan: {
    fontSize: 13,
    lineHeight: 18,
  },
  right: {
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 0,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  perMonth: {
    fontSize: 13,
    lineHeight: 18,
  },
  next: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
  },
});
