import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * "Yeni hedef" kesik kenarlı CTA (Design B, Goals.dc.html). Toplam birikim kartı ile hedef listesi
 * arasında durur — eski header "+" / FAB'ın yerini alır.
 */
export function NewGoalCTACard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('goals.newGoalCta')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { borderColor: colors.outline },
        pressed && { backgroundColor: colors.surfaceContainer },
      ]}
    >
      <Icon name="plus" size={18} color={colors.onSurface} strokeWidth={2.5} />
      <Text variant="bodyMd" style={styles.label} numberOfLines={1}>
        {t('goals.newGoalCta')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 56,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 20,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  label: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
});
