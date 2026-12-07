import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';

export type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  /** Geri butonu göster (stack ekranları). Varsayılan true. Sekmelerde false. */
  back?: boolean;
  onBack?: () => void;
  /** Sağ üst slot (ör. "+" IconButton). */
  right?: ReactNode;
};

/**
 * Stack/sekme ekran başlığı: üstte yuvarlak geri butonu (+ sağ slot), altında
 * sola yaslı büyük başlık ve isteğe bağlı alt yazı.
 */
export function ScreenHeader({ title, subtitle, back = true, onBack, right }: ScreenHeaderProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const showTopRow = back || !!right;
  return (
    <View style={styles.wrap}>
      {showTopRow ? (
        <View style={styles.topRow}>
          {back ? (
            <IconButton
              icon="chevron-left"
              accessibilityLabel={t('common.back', { defaultValue: 'Back' })}
              onPress={onBack ?? (() => router.back())}
            />
          ) : (
            <View />
          )}
          {right ?? null}
        </View>
      ) : null}
      <Text variant="headlineXlMobile" accessibilityRole="header" numberOfLines={2}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="bodyMd" color="onSurfaceVariant">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.containerMargin - 4,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
});
