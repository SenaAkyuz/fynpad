import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/useTheme';

export type InfoTipProps = {
  /** Açıklanan kavram: sheet başlığı ve "Bilgi: <kavram>" erişilebilirlik etiketi. */
  title: string;
  /** 1–2 kısa cümle. */
  body: string;
  /** İkon rengi; koyu hero üstünde `onHeroVariant` verilir. Varsayılan `onSurfaceVariant`. */
  color?: string;
  /** İkon boyutu (varsayılan 15). Dokunma alanı her boyutta en az 44pt. */
  size?: number;
  style?: StyleProp<ViewStyle>;
};

const HIT = 44;

/**
 * Finansal kavramın yanındaki küçük (i) bilgi kontrolü (DESIGN.md "Metin minimalizmi"):
 * açıklama ekranda paragraf olarak durmaz; dokununca kısa bir alt sayfada açılır.
 */
export function InfoTip({ title, body, color, size = 15, style }: InfoTipProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const box = size + 8;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.infoAbout', { concept: title })}
        hitSlop={Math.max(0, (HIT - box) / 2)}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.btn, { width: box, height: box }, pressed && styles.pressed, style]}
      >
        <Icon name="info" size={size} color={color ?? colors.onSurfaceVariant} strokeWidth={2} />
      </Pressable>
      <BottomSheet visible={open} title={title} onClose={() => setOpen(false)} bodyStyle={styles.body}>
        <Text variant="bodyMd" color="onSurfaceVariant">
          {body}
        </Text>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  body: { paddingTop: 4, paddingBottom: 8 },
});
