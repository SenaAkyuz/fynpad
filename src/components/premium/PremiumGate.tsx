import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { useEntitlement, type Feature } from '@/lib/entitlements';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Premium aracını açmayı dener; kilitliyse abonelik ekranını açar ve false döner. */
export function useRequirePremium(feature: Feature) {
  const router = useRouter();
  const allowed = useEntitlement(feature);
  return (): boolean => {
    if (allowed) return true;
    router.push({ pathname: '/premium', params: { feature } });
    return false;
  };
}

/** Kilitli Premium aracı için sakin bilgi kartı (veri gizlenmez; yalnızca araç kapalı). */
export function PremiumLockedPanel({ feature }: { feature: Feature }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={[styles.panel, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={[styles.badge, { backgroundColor: colors.hero }]}>
        <Icon name="lock" size={22} color={colors.accent} strokeWidth={1.8} />
      </View>
      <Text variant="headlineSm" style={styles.center}>
        {t(`premium.features.${feature}.title`)}
      </Text>
      <Text variant="bodyMd" color="onSurfaceVariant" style={styles.center}>
        {t(`premium.features.${feature}.body`)}
      </Text>
      <Button
        label={t('premium.seePlans')}
        onPress={() => router.push({ pathname: '/premium', params: { feature } })}
        style={styles.button}
      />
    </View>
  );
}

/**
 * Ekran düzeyinde kapı: Premium yoksa başlık + bilgi kartı; varsa ekranın kendisi.
 * Abonelik bitse de kullanıcının kayıtları silinmez (bu ekranlar yalnızca görünüm/araçtır).
 */
export function PremiumGate({
  feature,
  title,
  children,
}: {
  feature: Feature;
  title: string;
  children: ReactNode;
}) {
  const allowed = useEntitlement(feature);
  if (allowed) return <>{children}</>;
  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ScreenHeader title={title} />
        <View style={styles.content}>
          <PremiumLockedPanel feature={feature} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing.xl },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  panel: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 28,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.xl,
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  center: { textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: 6 },
});
