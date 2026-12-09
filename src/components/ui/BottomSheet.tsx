import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { SlideInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { SCRIM, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Tüm sheet ve modal seçicilerin yatay iç boşluğu (başlık, gövde, alt alan). */
export const SHEET_PADDING_X = 20;

export type SheetHeaderProps = {
  title: string;
  /** Başlığın altında kısa açıklama (isteğe bağlı). */
  subtitle?: string;
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Ortak sheet başlığı: solda 20/600 başlık (+ isteğe bağlı açıklama), sağda 40pt yuvarlak kapat
 * (44pt dokunma alanı). SheetScreen ve BottomSheet bunu kullanır.
 */
export function SheetHeader({ title, subtitle, onClose, style }: SheetHeaderProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.header, style]}>
      <View style={styles.titles}>
        <Text variant="headlineMd" accessibilityRole="header" numberOfLines={2} style={styles.title}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodyMd" color="onSurfaceVariant">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="x"
        size={40}
        style={{ backgroundColor: colors.surfaceContainer }}
        accessibilityLabel={t('common.close')}
        onPress={onClose}
      />
    </View>
  );
}

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Gövdenin altında sabit duran alan (ana buton vb.). */
  footer?: ReactNode;
  /**
   * Sabit sheet yüksekliği (ör. arama listesi daralınca sheet zıplamasın: '82%').
   * Verilmezse sheet içerik kadar uzar; en fazla ekranın üst güvenli alanına kadar.
   */
  height?: DimensionValue;
  /** Gövdeye ek stil (gap vb.). Gövde zaten 20pt yatay boşluklu. */
  bodyStyle?: StyleProp<ViewStyle>;
};

/**
 * Alttan açılan modal sayfa (RN Modal). Tek kap: üst köşeler 28, tema yüzeyi, alt güvenli alan
 * boşluğu, karartılmış arka plan (dokununca kapanır), ortak SheetHeader. Sürüklenerek
 * kapatılamadığı için tutamak çizilmez.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  height,
  bodyStyle,
}: BottomSheetProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.root, { paddingTop: insets.top + spacing.xl }]}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
          />
          <Animated.View
            entering={reduceMotion ? undefined : SlideInDown.duration(240)}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surfaceContainerLowest,
                paddingBottom: Math.max(insets.bottom, spacing.xl),
              },
              height != null ? { height } : null,
            ]}
          >
            <SheetHeader title={title} subtitle={subtitle} onClose={onClose} />
            <View style={[styles.body, height != null && styles.flex, bodyStyle]}>{children}</View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: SCRIM },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  titles: { flex: 1, gap: 2 },
  title: { fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '100%',
    flexShrink: 1,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  body: {
    flexShrink: 1,
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.sm,
  },
  footer: {
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.md,
    gap: 10,
  },
});
