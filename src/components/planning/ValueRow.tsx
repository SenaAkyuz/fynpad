import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Etiket + sağa yaslı tutar satırı (ListGroup içinde). */
export function ValueRow({
  label,
  value,
  hint,
  emphasis,
  negative,
}: {
  label: string;
  value: string;
  /** Etiketin altında soluk ikinci satır (ör. tarih). */
  hint?: string;
  emphasis?: boolean;
  negative?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.valueRow}
      accessible
      accessibilityLabel={`${label}${hint ? `, ${hint}` : ''}, ${value}`}
    >
      <View style={styles.flex}>
        <Text variant="bodyMd">{label}</Text>
        {hint ? (
          <Text variant="labelSm" color="onSurfaceVariant">
            {hint}
          </Text>
        ) : null}
      </View>
      <Text
        variant="labelMd"
        style={[
          styles.value,
          emphasis && styles.valueStrong,
          { color: negative ? colors.tertiary : colors.onSurface },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    gap: spacing.md,
  },
  flex: { flex: 1, gap: 2 },
  value: { fontVariant: ['tabular-nums'] },
  valueStrong: { fontSize: 16 },
});
