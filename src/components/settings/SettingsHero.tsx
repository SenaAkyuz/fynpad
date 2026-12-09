import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/useTheme';

export type HeroStatusTile = {
  key: string;
  icon: IconName;
  label: string;
  value: string;
  onPress: () => void;
  /** Açık/aktif durum: ikon lime, değerin önünde yeşil nokta. */
  active?: boolean;
};

export type SettingsHeroProps = {
  name: string;
  email: string;
  onEditProfile: () => void;
  tiles: HeroStatusTile[];
};

/**
 * Ayarlar hero'su (ana sayfa dili, koyu zemin): ortada başlık, büyük lime avatar + ad/e-posta,
 * "Profili düzenle" hapı ve altında 2×2 hızlı durum karoları (para birimi, tema, dil, kilit).
 */
export function SettingsHero({ name, email, onEditProfile, tiles }: SettingsHeroProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const trimmed = name.trim();
  const displayName = trimmed || email.split('@')[0] || t('settings.profile.noName');
  const initial = (trimmed[0] ?? email.trim()[0] ?? 'M').toUpperCase();

  const rows: HeroStatusTile[][] = [];
  for (let i = 0; i < tiles.length; i += 2) rows.push(tiles.slice(i, i + 2));

  return (
    <View>
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          style={[styles.headerTitle, { color: colors.onHero }]}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {t('settings.title')}
        </Text>
      </View>

      <View style={styles.profile}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${displayName}, ${t('settings.profile.editAction')}`}
          onPress={onEditProfile}
          style={({ pressed }) => [styles.avatar, { backgroundColor: colors.accent }, pressed && styles.pressed]}
        >
          <Text style={[styles.initial, { color: colors.onAccent }]} allowFontScaling={false}>
            {initial}
          </Text>
        </Pressable>

        <View style={styles.identity}>
          <Text style={[styles.name, { color: colors.onHero }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {displayName}
          </Text>
          {email ? (
            <Text
              style={[styles.email, { color: colors.onHeroVariant }]}
              selectable={false}
              dataDetectorType="none"
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {email}
            </Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onEditProfile}
          hitSlop={4}
          style={({ pressed }) => [
            styles.editPill,
            { backgroundColor: colors.heroContainer },
            pressed && styles.pressed,
          ]}
        >
          <Icon name="edit-3" size={15} color={colors.accent} strokeWidth={2} />
          <Text style={[styles.editLabel, { color: colors.onHero }]} numberOfLines={1}>
            {t('settings.profile.editProfile', { defaultValue: 'Profili düzenle' })}
          </Text>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {rows.map((row, r) => (
          <View key={r} style={styles.gridRow}>
            {row.map((tile) => (
              <Pressable
                key={tile.key}
                accessibilityRole="button"
                accessibilityLabel={`${tile.label}: ${tile.value}`}
                onPress={tile.onPress}
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: colors.heroContainer },
                  pressed && styles.tilePressed,
                ]}
              >
                <View style={styles.tileHead}>
                  <View style={[styles.tileIcon, { backgroundColor: tile.active ? colors.accent : colors.hero }]}>
                    <Icon
                      name={tile.icon}
                      size={15}
                      color={tile.active ? colors.onAccent : colors.onHero}
                      strokeWidth={2}
                    />
                  </View>
                  <Icon name="chevron-right" size={15} color={colors.onHeroVariant} strokeWidth={2} />
                </View>
                <Text style={[styles.tileLabel, { color: colors.onHeroVariant }]} numberOfLines={1}>
                  {tile.label}
                </Text>
                <View style={styles.tileValueRow}>
                  {tile.active !== undefined ? (
                    <View
                      style={[styles.dot, { backgroundColor: tile.active ? ON_INK_POSITIVE : colors.onHeroVariant }]}
                    />
                  ) : null}
                  <Text
                    style={[styles.tileValue, { color: colors.onHero }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    maxFontSizeMultiplier={1.3}
                  >
                    {tile.value}
                  </Text>
                </View>
              </Pressable>
            ))}
            {row.length === 1 ? <View style={styles.tileSpacer} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Koyu zeminde olumlu yeşil (ana sayfa gelir rengi). */
const ON_INK_POSITIVE = '#5BD68B';

const styles = StyleSheet.create({
  header: { height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  profile: { alignItems: 'center', marginTop: 18 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
  },
  identity: { alignItems: 'center', gap: 4, marginTop: 16, alignSelf: 'stretch' },
  name: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  email: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 16,
    marginTop: 18,
  },
  editLabel: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 14, lineHeight: 18 },
  grid: { marginTop: 28, gap: 10 },
  gridRow: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 20,
    padding: 14,
    gap: 4,
  },
  tileSpacer: { flex: 1 },
  tilePressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  tileIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 17 },
  tileValueRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tileValue: {
    flexShrink: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  pressed: { opacity: 0.75 },
});
