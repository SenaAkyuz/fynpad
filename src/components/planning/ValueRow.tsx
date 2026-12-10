import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { getTone, type ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';

/** Etiket + sağa yaslı tutar satırı (ListGroup içinde). */
export function ValueRow({
  label,
  value,
  hint,
  emphasis,
  negative,
  tone,
}: {
  label: string;
  value: string;
  /** Etiketin altında soluk ikinci satır (ör. tarih). */
  hint?: string;
  emphasis?: boolean;
  negative?: boolean;
  /** Tutarı anlamlı tonla boyar (ör. varlık yeşil, borç coral). */
  tone?: ToneName;
}) {
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  const valueColor = tone ? getTone(tone, dark).fg : negative ? colors.tertiary : colors.onSurface;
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
          { color: valueColor },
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
