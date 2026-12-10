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

export type AccountRowProps = {
  /** Seçilebilir (arşivlenmemiş) hesaplar. */
  accounts: readonly Account[];
  /** Seçili hesap; null → `fallback` gösterilir (ör. para biriminin varsayılan hesabı). */
  value: string | null;
  fallback?: Account | null;
  onChange: (account: Account) => void;
  label?: string;
};

/**
 * Gruplu form satırı (DateRow ile aynı ölçüler): ikon + "Hesap" + seçili hesap adı + ›.
 * Dokununca ayarlar seçicisiyle aynı alt sheet'te hesap listesi açılır.
 */
export function AccountRow({ accounts, value, fallback, onChange, label }: AccountRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = accounts.find((a) => a.id === value) ?? fallback ?? null;
  const title = label ?? t('accounts.account');
  const selectedName = selected ? accountName(selected, t) : '';

  return (
    <View style={styles.row}>
      <MotionPressable scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${selectedName}`}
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
          {title}
        </Text>
        <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1} style={styles.value}>
          {selectedName}
        </Text>
        <Icon name="chevron-right" size={18} color={colors.outline} strokeWidth={1.9} />
      </MotionPressable>

      <PreferencePicker
        visible={open}
        title={title}
        options={accounts.map((a) => ({
          value: a.id,
          label: accountName(a, t),
          helperText: `${t(`accounts.types.${a.type}`)}, ${a.currency}`,
        }))}
        selectedValue={selected?.id ?? ''}
        onSelect={(id) => {
          const next = accounts.find((a) => a.id === id);
          if (next) onChange(next);
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
  },
  press: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
  },
  pressed: { opacity: 0.6 },
  label: { flex: 1, fontSize: 15 },
  value: { maxWidth: '55%' },
});
