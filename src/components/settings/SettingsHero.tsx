import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { LogoMark } from '@/components/ui/Logo';
import { Text } from '@/components/ui/Text';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type SettingsHeroProps = {
  name: string;
  email: string;
  onEditProfile: () => void;
  /** Kullanıcının Premium'u etkin mi (satırın alt metni buna göre). */
  premiumActive: boolean;
  onOpenPremium: () => void;
};

/**
 * Ayarlar hero'su (mürekkep zemin): soldan hizalı sekme başlığı, kompakt profil satırı (lime
 * avatar + ad/e-posta + chevron → profil düzenleme) ve ekrandaki tek marka bloğu olan Premium
 * satırı (gerçek MoneyPad işareti + "MoneyPad Premium" + kısa durum/değer satırı).
 */
export function SettingsHero({ name, email, onEditProfile, premiumActive, onOpenPremium }: SettingsHeroProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const trimmed = name.trim();
  const displayName = trimmed || email.split('@')[0] || t('settings.profile.noName');
  const initial = (trimmed[0] ?? email.trim()[0] ?? 'M').toUpperCase();
  const premiumLine = premiumActive ? t('premium.active') : null;

  return (
    <View>
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          style={[styles.headerTitle, { color: colors.onHero }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {t('settings.title')}
        </Text>
      </View>

      <MotionPressable scaleTo={PRESS_SCALE.card}
        accessibilityRole="button"
        accessibilityLabel={`${displayName}, ${t('settings.profile.editAction')}`}
        onPress={onEditProfile}
        style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
      >
        <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
          <Text style={[styles.initial, { color: colors.onAccent }]} maxFontSizeMultiplier={1.2}>
            {initial}
          </Text>
        </View>
        <View style={styles.identity}>
          <Text style={[styles.name, { color: colors.onHero }]} numberOfLines={1}>
            {displayName}
          </Text>
          {email ? (
            <Text
              style={[styles.email, { color: colors.onHeroVariant }]}
              selectable={false}
              dataDetectorType="none"
              numberOfLines={1}
            >
              {email}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron-right" size={20} color={colors.onHeroVariant} strokeWidth={2} />
      </MotionPressable>

      <MotionPressable scaleTo={PRESS_SCALE.card}
        accessibilityRole="button"
        accessibilityLabel={premiumLine ? `${t('premium.title')}, ${premiumLine}` : t('premium.title')}
        onPress={onOpenPremium}
        style={({ pressed }) => [
          styles.premium,
          { backgroundColor: colors.heroContainer },
          pressed && styles.pressed,
        ]}
      >
        <LogoMark tone="dark" size={40} />
        <View style={styles.identity}>
          <Text style={[styles.premiumTitle, { color: colors.onHero }]} numberOfLines={1}>
            {t('premium.title')}
          </Text>
          {premiumLine ? (
            <Text style={[styles.premiumLine, { color: colors.accent }]}>{premiumLine}</Text>
          ) : null}
        </View>
        <Icon name="chevron-right" size={20} color={colors.onHeroVariant} strokeWidth={2} />
      </MotionPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 44, justifyContent: 'center' },
  headerTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    marginTop: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.6,
  },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.4,
  },
  email: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 14,
    lineHeight: 19,
  },
  premium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    marginTop: 20,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: radii.xl - 4,
  },
  premiumTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  premiumLine: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
  },
  pressed: { opacity: 0.75 },
});
