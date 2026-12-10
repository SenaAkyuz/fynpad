import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import type { ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type EmptyStateProps = {
  icon: IconName;
  /** @deprecated Boş durumda tonlu karo yok; ikon her zaman ikincil mürekkep. Yok sayılır. */
  tone?: ToneName;
  title?: string;
  body?: string;
  /** Kartın altındaki eylem butonu. */
  action?: { label: string; icon?: IconName; onPress: () => void };
  /** Verilirse kartın tamamı dokunulabilir olur (eylem butonu yerine). */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Ortak boş durum kartı: beyaz yuvarlak kart (r20), isteğe bağlı 17/600 başlık, soluk kısa ifade
 * ve tek ikincil eylem. Eylem varsa ikon lime dairede (İçe aktarma ve Bütçe ekle karolarıyla aynı
 * marka vurgusu: "buradan başla"); yalnız bilgi veren boş durumda karosuz ikincil mürekkep.
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
  onPress,
  accessibilityLabel,
  style,
}: EmptyStateProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {action || onPress ? (
        <View style={[styles.badge, { backgroundColor: colors.accent }]}>
          <Icon name={icon} size={24} color={colors.onAccent} strokeWidth={1.9} />
        </View>
      ) : (
        <Icon name={icon} size={28} color={colors.onSurfaceVariant} strokeWidth={1.7} />
      )}
      {title ? (
        <Text variant="titleSm" style={styles.title}>
          {title}
        </Text>
      ) : null}
      {body ? (
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.body}>
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button label={action.label} icon={action.icon} variant="secondary" onPress={action.onPress} />
      ) : null}
    </>
  );
  const cardStyle = [styles.card, { backgroundColor: colors.surfaceContainerLowest }, style];

  if (onPress) {
    return (
      <MotionPressable scaleTo={PRESS_SCALE.button}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title ?? body}
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
      >
        {content}
      </MotionPressable>
    );
  }
  return <View style={cardStyle}>{content}</View>;
}

const styles = StyleSheet.create({
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  card: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  title: { textAlign: 'center' },
  body: { textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
