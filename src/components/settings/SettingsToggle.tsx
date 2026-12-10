import { StyleSheet, View } from 'react-native';

import { SETTINGS_GLYPH_SIZE, useSettingsIconStyle } from '@/components/settings/SettingsSection';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import type { ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type SettingsToggleProps = {
  icon?: IconName;
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  /** Etiket altında küçük açıklama (örn. "Önce cihaz kilidi açılmalı"). */
  hint?: string;
  /** İkon karosunun tonu. Varsayılan 'neutral'. */
  tone?: ToneName;
};

/**
 * Toggle ayar satırı: solda ikon (bölüme göre 36pt nötr karo ya da karosuz ikincil mürekkep glif)
 * + label (+ hint), sağda 50×30 anahtar. Açık: mürekkep ray + lime top; kapalı: açık gri ray +
 * beyaz top. Pasif satır soluklaştırılmaz: neden pasif olduğunu hint söyler. SettingsRow ile aynı ölçüler.
 */
export function SettingsToggle({
  icon,
  label,
  value,
  onValueChange,
  disabled = false,
  hint,
  tone = 'neutral',
}: SettingsToggleProps) {
  const { colors } = useTheme();
  const iconStyle = useSettingsIconStyle();
  return (
    <View style={styles.row}>
      <View style={styles.left}>
        {icon ? (
          iconStyle === 'glyph' ? (
            <View style={styles.glyph}>
              <Icon name={icon} size={20} color={colors.onSurfaceVariant} strokeWidth={1.9} />
            </View>
          ) : (
            <CategoryIcon icon={icon} tone={tone} size={36} shape="square" style={styles.tile} />
          )
        ) : null}
        <View style={styles.texts}>
          <Text variant="bodyMd" numberOfLines={1} style={styles.label}>
            {label}
          </Text>
          {hint ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.hint}>
              {hint}
            </Text>
          ) : null}
        </View>
      </View>

      <Switch value={value} onValueChange={onValueChange} accessibilityLabel={label} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 14,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  tile: { borderRadius: 10 },
  glyph: { width: SETTINGS_GLYPH_SIZE, alignItems: 'center', justifyContent: 'center' },
  texts: {
    flex: 1,
    gap: 2,
  },
  label: { fontFamily: 'Geist_500Medium', fontWeight: '500' },
  hint: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
});
