import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type RecurringToggleProps = {
  value: boolean;
  onChange: (next: boolean) => void;
  /**
   * true → beyaz bir grubun içindeki satır: kendi zemini/köşesi yok.
   * false (varsayılan) → tek başına duran dolgulu satır.
   */
  grouped?: boolean;
};

/**
 * "Tekrarla" anahtarı. Açıldığında altına <RecurringConfig /> gelir.
 * Açıkken mürekkep ray + lime top (SettingsToggle ile aynı dil).
 */
export function RecurringToggle({ value, onChange, grouped = false }: RecurringToggleProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={[styles.row, !grouped && [styles.standalone, { backgroundColor: colors.surfaceContainer }]]}>
      <Icon name="repeat" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
      <Text variant="labelMd" style={styles.label} numberOfLines={1}>
        {t('recurring.toggle')}
      </Text>
      <Switch
        accessibilityLabel={t('recurring.toggle')}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.surfaceContainerHighest, true: colors.onSurface }}
        thumbColor={value ? colors.accent : colors.surfaceContainerLowest}
        ios_backgroundColor={colors.surfaceContainerHighest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  standalone: {
    borderRadius: 18,
  },
  label: {
    flex: 1,
    fontSize: 15,
  },
});
