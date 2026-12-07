import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type ProfileCardProps = {
  /** Görünen ad; boşsa fallback metin gösterilir. */
  name: string;
  email: string;
  onPress: () => void;
};

/**
 * Settings üst profil kartı (Design B): beyaz kart, mürekkep daire avatar + lime baş harf,
 * ad + e-posta + chevron. Tap → /profile-edit.
 */
export function ProfileCard({ name, email, onPress }: ProfileCardProps) {
  const { colors } = useTheme();
  const trimmed = name.trim();
  const initial = (trimmed[0] ?? email.trim()[0] ?? 'F').toUpperCase();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? colors.surfaceContainer : colors.surfaceContainerLowest,
        },
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: colors.hero }]}>
        <Text variant="headlineSm" style={[styles.initial, { color: colors.accent }]}>
          {initial}
        </Text>
      </View>
      <View style={styles.texts}>
        <Text variant="bodyLg" numberOfLines={1} style={styles.name}>
          {trimmed || email.split('@')[0]}
        </Text>
        <Text variant="labelMd" color="onSurfaceVariant" numberOfLines={1} style={styles.email}>
          {email}
        </Text>
      </View>
      <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: spacing.lg,
    borderRadius: 20,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontSize: 20, lineHeight: 24 },
  texts: {
    flex: 1,
    gap: 2,
  },
  name: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', lineHeight: 22 },
  email: { fontFamily: 'Geist_400Regular', fontWeight: '400' },
});
