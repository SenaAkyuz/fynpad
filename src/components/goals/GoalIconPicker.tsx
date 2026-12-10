import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon, type IconName } from '@/components/ui/Icon';
import { type ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Hedef ikon kataloğu (Part 14). Line-art Icon; maketler tek renkli olduğundan tüm ikonlar nötr
 * ton taşır (alan geriye dönük uyumluluk için duruyor). Picker'da 46pt yuvarlak karolar, seçili
 * olan lime zemin + mürekkep ikon (GoalEdit.dc.html).
 */
type GoalIconDef = { key: string; icon: IconName; tone: ToneName };

export const GOAL_ICONS: GoalIconDef[] = [
  { key: 'plane', icon: 'plane', tone: 'neutral' }, // Tatil
  { key: 'home', icon: 'home', tone: 'neutral' }, // Ev
  { key: 'car', icon: 'car', tone: 'neutral' }, // Araba
  { key: 'phone', icon: 'smartphone', tone: 'neutral' }, // Telefon
  { key: 'gift', icon: 'gift', tone: 'neutral' }, // Hediye
  { key: 'graduation', icon: 'graduation-cap', tone: 'neutral' }, // Eğitim
  { key: 'piggy', icon: 'piggy-bank', tone: 'neutral' }, // Genel birikim
  { key: 'heart', icon: 'heart', tone: 'neutral' }, // Sağlık / Acil
  { key: 'star', icon: 'star', tone: 'neutral' }, // Diğer
];

const ICON_BY_KEY = new Map(GOAL_ICONS.map((g) => [g.key, g]));

export function getGoalIcon(key: string | null): GoalIconDef {
  return (key && ICON_BY_KEY.get(key)) || GOAL_ICONS[GOAL_ICONS.length - 1];
}

export type GoalIconProps = {
  iconKey: string | null;
  size?: number;
};

/** Bir icon_key'i görsele çevirir: nötr yuvarlatılmış kare karo. */
export function GoalIcon({ iconKey, size = 48 }: GoalIconProps) {
  const def = getGoalIcon(iconKey);
  return <CategoryIcon icon={def.icon} tone={def.tone} size={size} shape="square" />;
}

export type GoalIconPickerProps = {
  value: string;
  onChange: (key: string) => void;
};

/**
 * İkon seçim satırı (GoalEdit.dc.html): 46pt yuvarlak karolar, 8pt aralık, sarar. Seçili → lime
 * zemin; diğerleri beyaz sheet üstünde kâğıt (#F2F3F5) yüzey + mürekkep ikon.
 */
export function GoalIconPicker({ value, onChange }: GoalIconPickerProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.grid}>
      {GOAL_ICONS.map((def) => {
        const active = def.key === value;
        return (
          <MotionPressable scaleTo={PRESS_SCALE.icon}
            key={def.key}
            accessibilityRole="button"
            accessibilityLabel={t(`iconNames.${def.icon}`, { defaultValue: def.key })}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(def.key)}
            style={({ pressed }) => [
              styles.tile,
              { backgroundColor: active ? colors.accent : colors.background },
              pressed && styles.pressed,
            ]}
          >
            <Icon name={def.icon} size={20} color={active ? colors.onAccent : colors.onSurface} strokeWidth={1.9} />
          </MotionPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
