import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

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
  /**
   * 'white' (varsayılan): kâğıt sayfada beyaz grup, #E6E7EA ayırıcı.
   * 'paper': beyaz sheet içinde #F2F3F5 grup (r18), #E1E2E6 ayırıcı (maket sheet'leri).
   */
  fill?: 'white' | 'paper';
  style?: StyleProp<ViewStyle>;
};

/**
 * Beyaz grup + satırlar arası ince çizgi. Kart yığını yerine kullanılan liste kabı.
 */
export function ListGroup({
  title,
  action,
  children,
  inset = spacing.lg,
  titleVariant = 'section',
  fill = 'white',
  style,
}: ListGroupProps) {
  const { colors } = useTheme();
  const paper = fill === 'paper';
  const dividerColor = paper ? colors.outlineVariant : colors.surfaceContainerHigh;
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
      <View
        style={[
          styles.card,
          paper && styles.cardPaper,
          { backgroundColor: paper ? colors.background : colors.surfaceContainerLowest },
        ]}
      >
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? (
              <View style={[styles.divider, { marginLeft: inset, backgroundColor: dividerColor }]} />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

/**
 * Bölüm başlığı: solda 22/600 başlık (+ isteğe bağlı soluk alt satır), sağda hap eylem.
 * `meta`: başlığın yanında küçük soluk sayı/etiket (ör. "4").
 * `info`: başlığın hemen yanında duran kontrol (ör. InfoButton); açıklama ekranda metin olarak durmaz.
 */
export function SectionTitle({
  title,
  action,
  subtitle,
  meta,
  info,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  subtitle?: string;
  meta?: string;
  info?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.titleRow}>
      <View style={styles.titleTexts}>
        <View style={styles.titleLine}>
          <Text variant="headlineSm" accessibilityRole="header" style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {meta ? (
            <View style={[styles.meta, { backgroundColor: colors.surfaceContainerHigh }]}>
              <Text style={[styles.metaText, { color: colors.onSurfaceVariant }]}>{meta}</Text>
            </View>
          ) : null}
          {info}
        </View>
        {subtitle ? (
          <Text variant="labelMd" color="onSurfaceVariant" style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? (
        <MotionPressable scaleTo={PRESS_SCALE.row}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={8}
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.actionPill,
            { backgroundColor: colors.surfaceContainerLowest },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.actionText, { color: colors.onSurface }]}>{action.label}</Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: 4,
  },
  titleTexts: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.6,
    flexShrink: 1,
  },
  subtitle: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
  meta: { minWidth: 24, height: 22, borderRadius: 11, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  metaText: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 12, fontVariant: ['tabular-nums'] },
  actionPill: { height: 32, borderRadius: 16, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 13 },
  pressed: { opacity: 0.7 },
  smallTitle: { paddingHorizontal: 4, marginBottom: -4 },
  card: { borderRadius: radii.xl - 4, overflow: 'hidden' },
  cardPaper: { borderRadius: 18 },
  divider: { height: 1 },
});
