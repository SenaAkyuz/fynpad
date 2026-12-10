import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { accountIcon, accountName } from '@/components/accounts/accountMeta';
import { PreferencePicker } from '@/components/settings/PreferencePicker';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Account } from '@/types/account';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

const NONE = '__none__';

/**
 * İsteğe bağlı hesap satırı (borç/alacak): "Hesaba bağlama" seçeneği dahil. AccountRow ile
 * aynı ölçüler. Seçilen hesabın yalnızca bakiyesi değişir; gelir/gider oluşmaz.
 */
export function OptionalAccountRow({
  accounts,
  value,
  onChange,
  label,
}: {
  accounts: readonly Account[];
  value: string | null;
  onChange: (accountId: string | null) => void;
  label: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = accounts.find((a) => a.id === value) ?? null;
  const shown = selected ? accountName(selected, t) : t('debts.noAccount');

  return (
    <View style={styles.row}>
      <MotionPressable scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
        onPress={() => setOpen(true)}
      >
        <Icon
          name={selected ? accountIcon(selected) : 'wallet'}
          size={18}
          color={colors.onSurfaceVariant}
          strokeWidth={1.9}
        />
        <Text variant="labelMd" style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1} style={styles.value}>
          {shown}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </MotionPressable>
      <PreferencePicker
        visible={open}
        title={label}
        options={[
          { value: NONE, label: t('debts.noAccount'), helperText: t('debts.noAccountHint') },
          ...accounts.map((a) => ({
            value: a.id,
            label: accountName(a, t),
            helperText: `${t(`accounts.types.${a.type}`)}, ${a.currency}`,
          })),
        ]}
        selectedValue={value ?? NONE}
        onSelect={(v) => onChange(v === NONE ? null : v)}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: spacing.lg },
  press: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  pressed: { opacity: 0.6 },
  label: { flex: 1, fontSize: 15 },
  value: { maxWidth: '55%' },
});
