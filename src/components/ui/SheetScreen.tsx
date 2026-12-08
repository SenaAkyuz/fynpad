import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/IconButton';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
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
 * Modal ekran iskeleti (alttan kayan sayfa): tutamak, solda başlık, sağda yuvarlak kapat,
 * kaydırılabilir içerik, yapışkan alt buton alanı. Çentikli iPhone'larda üst/alt inset'e uyar.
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
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // iOS pageSheet modal zaten status bar'ın altından başlar; Android tam ekran → inset gerekir.
  const topPad = Platform.OS === 'ios' ? spacing.sm : insets.top + spacing.sm;
  // Kök ve alt alan beyaz (mockup); içerideki alan/gruplar kâğıt (colors.background).

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceContainerLowest, paddingTop: topPad }]}>
      <View style={[styles.grabber, { backgroundColor: colors.surfaceContainerHighest }]} />
      <View style={styles.header}>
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
          accessibilityLabel={t('common.close', { defaultValue: 'Close' })}
          onPress={onClose ?? (() => router.back())}
        />
      </View>
      <OfflineBanner />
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
          <View style={[styles.flex, contentStyle]}>{children}</View>
        )}
        {footer ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: colors.surfaceContainerLowest,
                paddingBottom: Math.max(insets.bottom, spacing.xl),
              },
            ]}
          >
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {!footer ? <View style={{ height: insets.bottom }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  // Mockup: tutamak 36×5 #D9DADD, başlık satırı 14/20/6, başlık 24/600 −0.7, kapat 40 #EDEEF0.
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 6,
  },
  titles: { flex: 1, gap: 2 },
  title: { fontSize: 24, lineHeight: 30, letterSpacing: -0.7 },
  content: {
    paddingHorizontal: 20,
    paddingTop: spacing.sm,
    paddingBottom: spacing['2xl'],
    gap: 22,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: spacing.md,
    gap: 10,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
});
