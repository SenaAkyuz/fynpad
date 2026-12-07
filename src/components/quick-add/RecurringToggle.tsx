import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { type ToneName } from '@/theme/tones';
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
  /** Verilirse ikon, bu tonda küçük kare karo (34) içinde çizilir (canlı grup satırları). */
  tone?: ToneName;
};

/**
 * "Tekrarla" anahtarı. Açıldığında altına <RecurringConfig /> gelir.
 * Açıkken mürekkep ray + lime top (SettingsToggle ile aynı dil).
 */
export function RecurringToggle({ value, onChange, grouped = false, tone }: RecurringToggleProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={[styles.row, !grouped && [styles.standalone, { backgroundColor: colors.surfaceContainer }]]}>
      {tone ? (
        <CategoryIcon icon="repeat" tone={tone} size={34} shape="square" />
      ) : (
        <Icon name="repeat" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
      )}
      <Text variant="labelMd" style={styles.label} numberOfLines={1}>
        {t('recurring.toggle')}
      </Text>
      <Switch accessibilityLabel={t('recurring.toggle')} value={value} onValueChange={onChange} />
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
