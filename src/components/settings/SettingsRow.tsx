import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SETTINGS_GLYPH_SIZE, useSettingsIconStyle } from '@/components/settings/SettingsSection';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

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
  /** Tehlike rengi (Hesabı sil gibi). */
  danger?: boolean;
  disabled?: boolean;
  /** İşlem sürüyor (ör. çıkış yapılıyor): ekran okuyucuya bildirilir, satır basılamaz. */
  busy?: boolean;
  /** İkon karosunun tonu. Maket tek renkli: her satır nötr karo; danger satırı açık kırmızı karo. */
  tone?: ToneName;
};

/**
 * Tıklanır ayarlar satırı: solda ikon (bölüme göre 36pt nötr karo ya da karosuz ikincil mürekkep
 * glif) + label, sağda değer/chevron veya özel slot. Toggle satırları için SettingsToggle kullanılır.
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
  busy = false,
  tone,
}: SettingsRowProps) {
  const { colors } = useTheme();
  const iconStyle = useSettingsIconStyle();
  const tileTone: ToneName = tone ?? 'neutral';
  const labelColor = danger ? 'tertiary' : 'onSurface';
  const inactive = disabled || busy;

  const renderIcon = () => {
    if (!icon) return null;
    if (iconStyle === 'glyph') {
      return (
        <View style={styles.glyph}>
          <Icon
            name={icon}
            size={20}
            color={danger ? colors.tertiary : colors.onSurfaceVariant}
            strokeWidth={1.9}
          />
        </View>
      );
    }
    return danger ? (
      <View style={[styles.tile, { backgroundColor: colors.tertiaryContainer }]}>
        <Icon name={icon} size={17} color={colors.tertiary} strokeWidth={1.9} />
      </View>
    ) : (
      <CategoryIcon icon={icon} tone={tileTone} size={36} shape="square" style={styles.tileRadius} />
    );
  };

  return (
    <MotionPressable scaleTo={PRESS_SCALE.row}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { disabled: inactive, busy } : undefined}
      disabled={inactive || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && onPress ? { backgroundColor: colors.surfaceContainer } : null,
        inactive && styles.disabled,
      ]}
    >
      <View style={styles.left}>
        {renderIcon()}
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
    </MotionPressable>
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
  glyph: {
    width: SETTINGS_GLYPH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
