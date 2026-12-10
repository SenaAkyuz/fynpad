import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SHEET_PADDING_X, SheetHeader } from '@/components/ui/BottomSheet';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { spacing } from '@/theme/tokens';
import { KeyboardSpacer } from '@/components/ui/KeyboardSpacer';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

export type SheetScreenProps = {
  title: string;
  /** Başlığın altında küçük açıklama. */
  subtitle?: string;
  onClose?: () => void;
  children: ReactNode;
  /** Alta yapışık alan (ana buton vb.). Klavye açılınca yukarı kalkar, safe-area'ya uyar. */
  footer?: ReactNode;
  /** false → içerik kendi ScrollView/FlatList'ini yönetir. */
  scroll?: boolean;
  contentStyle?: ViewStyle;
};

/**
 * Modal ekran iskeleti (alttan kayan sayfa): ortak SheetHeader (solda başlık, sağda yuvarlak
 * kapat), kaydırılabilir içerik, yapışkan alt buton alanı. Çentikli iPhone'larda üst/alt inset'e
 * uyar. Tutamak yalnızca iOS'ta: orada modal aşağı kaydırılarak kapanır; Android'de tam ekran
 * açıldığı için sürüklenemez, tutamak çizilmez.
 */
export function SheetScreen({
  title,
  subtitle,
  onClose,
  children,
  footer,
  scroll = true,
  contentStyle,
}: SheetScreenProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // iOS pageSheet modal zaten status bar'ın altından başlar; Android tam ekran → inset gerekir.
  const topPad = Platform.OS === 'ios' ? spacing.sm : insets.top + spacing.sm;
  // Kök ve alt alan beyaz (mockup); içerideki alan/gruplar kâğıt (colors.background).

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceContainerLowest, paddingTop: topPad }]}>
      {Platform.OS === 'ios' ? (
        <View style={[styles.grabber, { backgroundColor: colors.outline }]} />
      ) : null}
      <SheetHeader title={title} subtitle={subtitle} onClose={onClose ?? (() => router.back())} />
      <OfflineBanner />
      {/* iOS: KeyboardAvoidingView. Android: uçtan uca düzende pencere klavyeyle küçülmüyor; alttaki
          KeyboardSpacer klavye kadar yer açar, alt buton ve odaktaki alan klavyenin üstünde kalır. */}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[styles.content, contentStyle]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.plain, contentStyle]}>{children}</View>
        )}
        {footer ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: colors.surfaceContainerLowest,
                // Alt buton sistem gezinme çubuğuna yapışmasın: inset varsa üstüne küçük boşluk.
                paddingBottom: insets.bottom > 0 ? insets.bottom + spacing.md : spacing.xl,
              },
            ]}
          >
            {footer}
          </View>
        ) : null}
        <KeyboardSpacer offset={footer ? insets.bottom : 0} />
      </KeyboardAvoidingView>
      {!footer ? <View style={{ height: insets.bottom }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  // iOS tutamağı 36×5; başlık satırı ortak SheetHeader (bkz. BottomSheet).
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3 },
  content: {
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.sm,
    paddingBottom: spacing['2xl'],
    gap: 22,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  // Kaydırmasız gövde (ör. kendi FlatList'i olan önizleme) de aynı yatay kenar boşluğunu alır.
  plain: { paddingHorizontal: SHEET_PADDING_X, width: '100%', maxWidth: 600, alignSelf: 'center' },
  footer: {
    paddingHorizontal: SHEET_PADDING_X,
    paddingTop: spacing.md,
    gap: 10,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
});
