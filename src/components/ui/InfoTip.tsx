import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type InfoTipRow = { label: string; value: string };

export type InfoTipProps = {
  /** Açıklanan kavram: sheet başlığı ve "Bilgi: <kavram>" erişilebilirlik etiketi. */
  title: string;
  /** 1–2 kısa cümle. */
  body: string;
  /**
   * Gövdenin altında hizalı değer satırları (ör. diğer para birimlerindeki giderler). Finansal
   * tutarlar paragraf içine gömülmez; etiket solda, tutar sağda, tablo rakamlarıyla durur.
   */
  rows?: InfoTipRow[];
  /** İkon rengi; koyu hero üstünde `onHeroVariant` verilir. Varsayılan `onSurfaceVariant`. */
  color?: string;
  /** İkon boyutu (varsayılan 15). Dokunma alanı her boyutta en az 44pt. */
  size?: number;
  style?: StyleProp<ViewStyle>;
};

const HIT = 44;

/**
 * Finansal kavramın yanındaki küçük (i) bilgi kontrolü (DESIGN.md "Metin minimalizmi"):
 * açıklama ekranda paragraf olarak durmaz; dokununca kısa bir alt sayfada açılır. Alt sayfa
 * dışına dokunmak, kapat düğmesi ve Android geri tuşu kapatır.
 */
export function InfoTip({ title, body, rows, color, size = 15, style }: InfoTipProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const box = size + 8;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.infoAbout', { concept: title })}
        accessibilityState={{ expanded: open }}
        hitSlop={Math.max(0, (HIT - box) / 2)}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.btn, { width: box, height: box }, pressed && styles.pressed, style]}
      >
        <Icon name="info" size={size} color={color ?? colors.onSurfaceVariant} strokeWidth={2} />
      </Pressable>
      <BottomSheet visible={open} title={title} onClose={() => setOpen(false)} bodyStyle={styles.body}>
        <Text variant="bodyMd" color="onSurfaceVariant" style={styles.bodyText}>
          {body}
        </Text>
        {rows && rows.length > 0 ? (
          <View style={[styles.rows, { backgroundColor: colors.surfaceContainer }]}>
            {rows.map((r, i) => (
              <Fragment key={`${r.label}-${i}`}>
                {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} /> : null}
                <View style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.value}`}>
                  <Text variant="labelMd" color="onSurfaceVariant" numberOfLines={1} style={styles.rowLabel}>
                    {r.label}
                  </Text>
                  <Text variant="labelMd" style={styles.rowValue}>
                    {r.value}
                  </Text>
                </View>
              </Fragment>
            ))}
          </View>
        ) : null}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  body: { paddingTop: spacing.xs, paddingBottom: spacing.sm, gap: spacing.lg },
  bodyText: { fontSize: 16, lineHeight: 23 },
  rows: { borderRadius: 16, paddingHorizontal: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 48,
  },
  rowLabel: { flexShrink: 1 },
  rowValue: { flexShrink: 1, textAlign: 'right', fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontVariant: ['tabular-nums'] },
  divider: { height: StyleSheet.hairlineWidth },
});
