import { Fragment, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { Easing, FadeIn, useReducedMotion } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type InfoButtonRow = { label: string; value: string };

export type InfoButtonProps = {
  /** Açıklanan kavram: balon başlığı ve "Bilgi: <kavram>" erişilebilirlik etiketi. */
  title: string;
  /** 1–2 kısa cümle. Ekranda ayrıca yazılmaz (DESIGN.md "Bilgi ikonu"). */
  body: string;
  /**
   * Gövdenin altında hizalı değer satırları (ör. diğer para birimlerindeki giderler). Finansal
   * tutarlar paragraf içine gömülmez; etiket solda, tutar sağda, tablo rakamlarıyla durur.
   */
  rows?: InfoButtonRow[];
  /** İkon rengi; koyu hero üstünde `onHeroVariant` verilir. Varsayılan `onSurfaceVariant`. */
  color?: string;
  /** İkon boyutu (varsayılan 15). Dokunma alanı her boyutta en az 44pt. */
  size?: number;
  /**
   * Varsayılan (i). Yalnız pasif bir kontrolün nedenini açıklarken o kontrolün kendi ikonu
   * verilir (ör. desteklenmeyen cihazda soluk mikrofon); balon davranışı aynı kalır.
   */
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

const HIT = 44;
const EDGE = 16;
const GAP = 6;
const MAX_W = 300;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

type Anchor = { x: number; y: number; w: number; h: number };

/**
 * Tek ortak bilgi (i) düğmesi (DESIGN.md "Bilgi ikonu"): açıklama varsayılan olarak görünmez;
 * dokununca ikonun yanında kompakt bir bilgi balonu açılır. Ekran karartılmaz, alt panel açılmaz.
 * Balonun dışına dokunmak, balona dokunmak ve Android geri tuşu kapatır; ekran okuyucuda balon
 * modal odak alır ve "Kapat" eylemiyle kapanır.
 */
export function InfoButton({ title, body, rows, color, size = 15, icon = 'info', style }: InfoButtonProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const { width: winW, height: winH } = useWindowDimensions();
  const ref = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const box = size + 8;

  const show = () => {
    setAnchor(null);
    setOpen(true);
    // Konum ölçülene kadar balon görünmez (opaklık 0): yanlış yerde bir kare bile çizilmez.
    ref.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }));
  };
  const close = () => {
    setOpen(false);
    setAnchor(null);
  };

  // Balon ikonun altında; ekranın alt yarısındaysa üstünde. Yatayda ikona ortalanır, kenara taşmaz.
  const bubbleW = Math.min(MAX_W, winW - EDGE * 2);
  const place = anchor
    ? {
        left: Math.min(Math.max(anchor.x + anchor.w / 2 - bubbleW / 2, EDGE), winW - EDGE - bubbleW),
        ...(anchor.y > winH * 0.55
          ? { bottom: winH - anchor.y + GAP }
          : { top: anchor.y + anchor.h + GAP }),
      }
    : { left: EDGE, top: winH / 3 };

  return (
    <>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={t('common.infoAbout', { concept: title })}
        accessibilityState={{ expanded: open }}
        hitSlop={Math.max(0, (HIT - box) / 2)}
        onPress={show}
        style={({ pressed }) => [styles.btn, { width: box, height: box }, pressed && styles.pressed, style]}
      >
        <Icon name={icon} size={size} color={color ?? colors.onSurfaceVariant} strokeWidth={2} />
      </Pressable>
      {open ? (
        <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          />
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(140).easing(EASE_OUT)}
            accessibilityViewIsModal
            style={[
              styles.bubble,
              place,
              !anchor && styles.hidden,
              {
                width: bubbleW,
                backgroundColor: colors.inverseSurface,
                // Koyu alanın üstünde de ayrışsın diye ince kenar.
                borderColor: colors.outline,
              },
            ]}
          >
            <Pressable onPress={close} accessibilityRole="text" style={styles.bubbleInner}>
              <Text variant="titleSm" style={{ color: colors.inverseOnSurface }} accessibilityRole="header">
                {title}
              </Text>
              <Text variant="caption" style={[styles.bodyText, { color: colors.inverseOnSurface }]}>
                {body}
              </Text>
              {rows && rows.length > 0 ? (
                <View style={styles.rows}>
                  {rows.map((r, i) => (
                    <Fragment key={`${r.label}-${i}`}>
                      {i > 0 ? (
                        <View style={[styles.divider, { backgroundColor: colors.inverseOnSurface }]} />
                      ) : null}
                      <View style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.value}`}>
                        <Text
                          variant="caption"
                          numberOfLines={1}
                          style={[styles.rowLabel, { color: colors.inverseOnSurface }]}
                        >
                          {r.label}
                        </Text>
                        <Text variant="caption" style={[styles.rowValue, { color: colors.inverseOnSurface }]}>
                          {r.value}
                        </Text>
                      </View>
                    </Fragment>
                  ))}
                </View>
              ) : null}
            </Pressable>
          </Animated.View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  hidden: { opacity: 0 },
  bubble: {
    position: 'absolute',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bubbleInner: { paddingHorizontal: spacing.lg - 2, paddingVertical: spacing.md, gap: 4 },
  bodyText: { opacity: 0.86, fontSize: 14, lineHeight: 20 },
  rows: { marginTop: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 30,
  },
  rowLabel: { flexShrink: 1, opacity: 0.86 },
  rowValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  divider: { height: StyleSheet.hairlineWidth, opacity: 0.2 },
});
