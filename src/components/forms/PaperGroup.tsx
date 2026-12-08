import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Sheet içindeki kâğıt satır grubu (Hızlı ekleme / Transfer ile aynı ölçüler): satırlar arası
 * ince çizgi ikon hizasından (16 + 18 + 12) başlar.
 */
export function PaperGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, { backgroundColor: colors.background }]}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
          ) : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 18, overflow: 'hidden' },
  divider: { height: 1, marginLeft: spacing.lg + 18 + spacing.md },
});
