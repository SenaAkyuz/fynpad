import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { formatAbsoluteDate } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { spacing } from '@/theme/tokens';

/** Tüm yasal metinlerin yürürlük tarihi (kullanıcı revize edince güncellenmeli). */
export const LEGAL_EFFECTIVE_DATE = '2026-12-09';

export type LegalScreenProps = {
  /** i18n namespace: 'privacy' | 'terms'. */
  namespace: 'privacy' | 'terms';
  /** Bölümlerin sırası — i18n `{namespace}.sections.{key}` altından çekilir. */
  sectionKeys: string[];
};

/**
 * Privacy Policy / Terms of Service ortak ekranı (Part 11 — store compliance).
 * İçerik tamamen i18n'den; metin TEMPLATE'tir, kullanıcı production öncesi revize eder.
 * Okunabilirlik: gövde 15/24, satır genişliği ~70 karakterle sınırlı (tablette).
 */
export function LegalScreen({ namespace, sectionKeys }: LegalScreenProps) {
  const { t } = useTranslation();
  const locale = useAppStore((s) => s.locale);

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t(`${namespace}.title`)} />

        <View style={styles.content}>
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.meta}>
            {t(`${namespace}.effectiveDate`, {
              // Ham ISO yerine yerel tarih: "9 Aralık 2026" / "December 9, 2026".
              date: formatAbsoluteDate(LEGAL_EFFECTIVE_DATE, locale),
            })}
          </Text>

          <Text variant="bodyMd" style={styles.body}>
            {t(`${namespace}.intro`)}
          </Text>

          {sectionKeys.map((key) => (
            <View key={key} style={styles.section}>
              <Text variant="headlineSm" accessibilityRole="header">
                {t(`${namespace}.sections.${key}.title`)}
              </Text>
              <Text variant="bodyMd" style={styles.body}>
                {t(`${namespace}.sections.${key}.body`)}
              </Text>
            </View>
          ))}

          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.contact}>
            {t(`${namespace}.contact`)}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.stackLg,
  },
  content: {
    paddingHorizontal: spacing.containerMargin - 4,
    gap: 22,
    maxWidth: 560,
  },
  meta: {
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    gap: spacing.sm,
  },
  // Opaklıkla soldurulmuş gövde metni kontrastı düşürüyordu; tam mürekkep, okuma metni.
  body: {
    fontSize: 15,
    lineHeight: 24,
  },
  contact: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.sm,
  },
});
