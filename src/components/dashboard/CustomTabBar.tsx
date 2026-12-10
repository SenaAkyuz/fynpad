import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { shadows, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Alt menü: ortalanmış koyu hap. Sıra değişmedi:
 * Dashboard · Analiz · [+ Ekle] · Hedefler · Ayarlar.
 * Aktif sekmenin arkasında açık renkli bir daire yaylanarak kayar; "+" lime ve
 * quick-add modal'ını açar. Etiketler görsel olarak yok, erişilebilirlik etiketinde duruyor.
 */
const TAB_ICONS: Record<string, IconName> = {
  dashboard: 'home',
  analytics: 'bar-chart',
  goals: 'target',
  settings: 'settings',
};
/** Hap içindeki slot sırası; 'add' sekme değil, eylem. */
const SLOTS = ['dashboard', 'analytics', 'add', 'goals', 'settings'] as const;

const SLOT = 48;
const GAP = 6;
const PAD = 6;
const slotX = (i: number) => PAD + i * (SLOT + GAP);

/**
 * Alt menünün ekranın altından kapladığı toplam yükseklik (hap + alt boşluk + güvenli alan).
 * Hapın yüksekliği sabit (slot + iki pad; metin yok) olduğundan ölçmeye gerek yok; reklam bandı
 * ve sekme ekranlarının alt boşluğu bunu kullanır (bkz. components/ads/AdBanner → useTabAdBand).
 */
export function tabBarHeight(bottomInset: number): number {
  return bottomInset + spacing.md + SLOT + PAD * 2;
}

const SPRING = { damping: 20, stiffness: 240, mass: 0.8 };

export function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const focusedName = state.routes[state.index]?.name;
  const activeSlot = Math.max(0, SLOTS.indexOf(focusedName as (typeof SLOTS)[number]));

  const x = useSharedValue(slotX(activeSlot));
  useEffect(() => {
    x.value = withSpring(slotX(activeSlot), SPRING);
  }, [activeSlot, x]);
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const renderTab = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) {
      return null;
    }
    const active = focusedName === name;

    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!active && !event.defaultPrevented) {
        void Haptics.selectionAsync();
        navigation.navigate(route.name);
      }
    };

    return (
      <MotionPressable scaleTo={PRESS_SCALE.icon}
        key={name}
        accessibilityRole="tab"
        accessibilityLabel={t(`tabs.${name}`)}
        accessibilityState={{ selected: active }}
        hitSlop={4}
        style={({ pressed }) => [styles.slot, pressed && styles.pressed]}
        onPress={onPress}
      >
        <Icon
          name={TAB_ICONS[name]}
          size={22}
          color={active ? colors.navActiveIcon : colors.navIcon}
          strokeWidth={2}
        />
      </MotionPressable>
    );
  };

  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + spacing.md }]} pointerEvents="box-none">
      <View
        accessibilityRole="tablist"
        style={[styles.pill, shadows.floating, { backgroundColor: colors.navBackground }]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { backgroundColor: colors.navActive }, indicatorStyle]}
        />

        {SLOTS.map((slot) =>
          slot === 'add' ? (
            <MotionPressable scaleTo={PRESS_SCALE.icon}
              key="add"
              accessibilityRole="button"
              accessibilityLabel={t('tabs.add')}
              hitSlop={4}
              style={({ pressed }) => [
                styles.slot,
                { backgroundColor: colors.accent },
                pressed && styles.pressed,
              ]}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/quick-add');
              }}
            >
              <Icon name="plus" size={24} color={colors.onAccent} strokeWidth={2.5} />
            </MotionPressable>
          ) : (
            renderTab(slot)
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    padding: PAD,
    borderRadius: 999,
  },
  indicator: {
    position: 'absolute',
    top: PAD,
    left: 0,
    width: SLOT,
    height: SLOT,
    borderRadius: SLOT / 2,
  },
  slot: {
    width: SLOT,
    height: SLOT,
    borderRadius: SLOT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    transform: [{ scale: 0.92 }],
  },
});
