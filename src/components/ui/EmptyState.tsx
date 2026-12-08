import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import type { IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import type { ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';

export type EmptyStateProps = {
  icon: IconName;
  /** İkon karosunun tonu. Varsayılan 'sky' (yumuşak lime). */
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
 * Ortak boş durum kartı: beyaz yuvarlak kart (r20), 48'lik tonlu ikon karosu, isteğe bağlı
 * 17/600 başlık, soluk açıklama ve ikincil eylem. Tüm listelerde aynı görünür.
 */
export function EmptyState({
  icon,
  tone = 'sky',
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
      <CategoryIcon icon={icon} tone={tone} size={48} />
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title ?? body}
        onPress={onPress}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }
  return <View style={cardStyle}>{content}</View>;
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  title: { textAlign: 'center' },
  body: { textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
