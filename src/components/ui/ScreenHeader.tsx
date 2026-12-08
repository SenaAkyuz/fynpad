import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useRouter } from '@/lib/navigation';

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
      <Text
        variant="headlineXlMobile"
        accessibilityRole="header"
        numberOfLines={2}
        style={back ? styles.stackTitle : styles.tabTitle}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text variant="bodyMd" color="onSurfaceVariant" style={back ? styles.stackSubtitle : styles.tabSubtitle}>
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
  },
  // Maket: geri → başlık 18, başlık → alt yazı 6 (stack); sekmede alt yazı 4.
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  stackTitle: { fontSize: 32, lineHeight: 38, letterSpacing: -1.1 },
  tabTitle: { fontSize: 34, lineHeight: 40, letterSpacing: -1.3 },
  stackSubtitle: { marginTop: 6 },
  tabSubtitle: { marginTop: 4 },
});
