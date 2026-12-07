import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';

export type ManageItem = {
  key: string;
  icon: IconName;
  label: string;
  /** Küçük soluk değer (ör. "12 kategori"). */
  value?: string;
  tone?: ToneName;
  onPress: () => void;
};

export type ManageGridProps = {
  /** 2 sütunlu beyaz karolar. */
  items: ManageItem[];
  /** Izgaranın altında tam genişlik koyu (mürekkep) öne çıkan eylem kartı. */
  feature?: ManageItem;
};

/**
 * "Yönet" ızgarası: 2 sütun beyaz karo (ikon karosu + etiket + küçük değer) ve altında tek
 * koyu öne çıkan kart (ör. Dışa aktar). Ekrandaki tek giriş animasyonu burada.
 */
export function ManageGrid({ items, feature }: ManageGridProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  const rows: ManageItem[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));

  return (
    <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)} style={styles.wrap}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={item.value ? `${item.label}, ${item.value}` : item.label}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: colors.surfaceContainerLowest },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.tileHead}>
                <CategoryIcon icon={item.icon} tone={item.tone ?? 'neutral'} size={40} shape="square" />
                <Icon name="arrow-up-right" size={16} color={colors.outline} strokeWidth={2} />
              </View>
              <View style={styles.texts}>
                <Text style={[styles.label, { color: colors.onSurface }]} numberOfLines={2}>
                  {item.label}
                </Text>
                {item.value ? (
                  <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1} style={styles.value}>
                    {item.value}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
          {row.length === 1 ? <View style={styles.spacer} /> : null}
        </View>
      ))}

      {feature ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={feature.value ? `${feature.label}, ${feature.value}` : feature.label}
          onPress={feature.onPress}
          style={({ pressed }) => [styles.feature, { backgroundColor: colors.hero }, pressed && styles.pressed]}
        >
          <View style={[styles.featureIcon, { backgroundColor: colors.accent }]}>
            <Icon name={feature.icon} size={20} color={colors.onAccent} strokeWidth={2} />
          </View>
          <View style={styles.featureTexts}>
            <Text style={[styles.featureLabel, { color: colors.onHero }]} numberOfLines={1}>
              {feature.label}
            </Text>
            {feature.value ? (
              <Text style={[styles.featureValue, { color: colors.onHeroVariant }]} numberOfLines={1}>
                {feature.value}
              </Text>
            ) : null}
          </View>
          <View style={[styles.featureChevron, { backgroundColor: colors.heroContainer }]}>
            <Icon name="chevron-right" size={18} color={colors.onHero} strokeWidth={2} />
          </View>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 128,
    borderRadius: 20,
    padding: 14,
    justifyContent: 'space-between',
    gap: 14,
  },
  spacer: { flex: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  tileHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  texts: { gap: 2 },
  label: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  value: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 12,
    minHeight: 72,
  },
  featureIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTexts: { flex: 1, minWidth: 0, gap: 2 },
  featureLabel: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 16, lineHeight: 21 },
  featureValue: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
  featureChevron: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
