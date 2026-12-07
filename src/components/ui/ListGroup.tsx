import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type ListGroupProps = {
  /** Grup başlığı (cümle düzeni, ör. "Güvenlik"). */
  title?: string;
  /** Başlığın sağındaki eylem (ör. "Tümünü gör"). */
  action?: { label: string; onPress: () => void };
  children: ReactNode;
  /** Satır ayırıcısı soldan girinti (ikonlu satırlarda ikon hizasından başlar). */
  inset?: number;
  /** 'small': 14/500 soluk başlık (ayarlar listeleri). Varsayılan 19px bölüm başlığı. */
  titleVariant?: 'section' | 'small';
  style?: StyleProp<ViewStyle>;
};

/**
 * Beyaz grup + satırlar arası ince çizgi. Kart yığını yerine kullanılan liste kabı.
 */
export function ListGroup({ title, action, children, inset = spacing.lg, titleVariant = 'section', style }: ListGroupProps) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.wrap, style]}>
      {title || action ? (
        titleVariant === 'small' ? (
          <Text variant="labelMd" color="onSurfaceVariant" accessibilityRole="header" style={styles.smallTitle}>
            {title}
          </Text>
        ) : (
          <SectionTitle title={title ?? ''} action={action} />
        )
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? (
              <View style={[styles.divider, { marginLeft: inset, backgroundColor: colors.outlineVariant }]} />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

/** Bölüm başlığı: solda 19px başlık, sağda isteğe bağlı metin eylemi. */
export function SectionTitle({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.titleRow}>
      <Text variant="headlineSm" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={action.onPress}>
          <Text variant="labelMd" color="onSurfaceVariant">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  title: { fontSize: 19, lineHeight: 24 },
  smallTitle: { paddingHorizontal: 4, marginBottom: -4 },
  card: { borderRadius: radii.xl - 4, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth },
});
