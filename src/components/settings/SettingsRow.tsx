import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type SettingsRowProps = {
  icon?: IconName;
  label: string;
  /** Label altında gösterilen açıklama satırı (örn. "Yeni işlemlerde ön seçili…"). */
  description?: string;
  /** Sağda gösterilen değer (örn. "TRY", "Türkçe"). */
  value?: string;
  onPress?: () => void;
  /** Sağda chevron göster (navigasyon satırı). value ile birlikte de çalışır. */
  showChevron?: boolean;
  /** Sağ slot override (örn. özel rozet). value/chevron yerine geçer. */
  right?: ReactNode;
  /** Tehlike rengi (Sign Out gibi). */
  danger?: boolean;
  disabled?: boolean;
  /** İkon karosunun tonu. Maket tek renkli: her satır nötr karo; danger satırı açık kırmızı karo. */
  tone?: ToneName;
};

/**
 * Tıklanır ayarlar satırı (maket): sol 36pt nötr ikon karosu + label, sağ değer/chevron veya özel slot.
 * Toggle satırları için SettingsToggle kullanılır.
 */
export function SettingsRow({
  icon,
  label,
  description,
  value,
  onPress,
  showChevron = true,
  right,
  danger = false,
  disabled = false,
  tone,
}: SettingsRowProps) {
  const { colors } = useTheme();
  const tileTone: ToneName = tone ?? 'neutral';
  const labelColor = danger ? 'tertiary' : 'onSurface';

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && onPress ? { backgroundColor: colors.surfaceContainer } : null,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.left}>
        {icon ? (
          danger ? (
            <View style={[styles.tile, { backgroundColor: colors.tertiaryContainer }]}>
              <Icon name={icon} size={17} color={colors.tertiary} strokeWidth={1.9} />
            </View>
          ) : (
            <CategoryIcon icon={icon} tone={tileTone} size={36} shape="square" style={styles.tileRadius} />
          )
        ) : null}
        <View style={styles.labelColumn}>
          <Text
            variant="bodyMd"
            color={labelColor}
            numberOfLines={1}
            style={styles.label}
          >
            {label}
          </Text>
          {description ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.description}>
              {description}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.right}>
        {right ?? (
          <>
            {value ? (
              <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1} style={styles.value}>
                {value}
              </Text>
            ) : null}
            {showChevron ? (
              <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
            ) : null}
          </>
        )}
      </View>
    </Pressable>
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
  tile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileRadius: { borderRadius: 10 },
  disabled: {
    opacity: 0.5,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
  },
  labelColumn: {
    flexShrink: 1,
    gap: 2,
  },
  label: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
  },
  description: {
    flexShrink: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
    maxWidth: '55%',
  },
  value: { flexShrink: 1 },
});
