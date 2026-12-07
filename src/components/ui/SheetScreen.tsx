import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/ui/IconButton';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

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

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: topPad }]}>
      <View style={[styles.grabber, { backgroundColor: colors.outlineVariant }]} />
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text variant="headlineMd" accessibilityRole="header" numberOfLines={2}>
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
          size={36}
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
                backgroundColor: colors.background,
                borderTopColor: colors.outlineVariant,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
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
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, marginBottom: spacing.md },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  titles: { flex: 1, gap: 2, paddingTop: 4 },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing['2xl'],
    gap: spacing.xl,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
