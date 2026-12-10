import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BrandTile } from '@/components/ui/BrandTile';
import type { IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Abonelik ikon kataloğu. `brand` → marka renginde kutu + baş harf; `icon` → line-art Icon.
 * Brief 4.4 "ikon/logo seçebilir" → predefined liste. (Upload MVP'de YOK.)
 */
type BrandIcon = { key: string; label: string; type: 'brand'; bg: string; initial: string };
type LineIcon = { key: string; label: string; type: 'icon'; icon: IconName };
export type ServiceIconDef = BrandIcon | LineIcon;

export const SERVICE_ICONS: ServiceIconDef[] = [
  { key: 'netflix', label: 'Netflix', type: 'brand', bg: '#E50914', initial: 'N' },
  { key: 'spotify', label: 'Spotify', type: 'brand', bg: '#1DB954', initial: 'S' },
  { key: 'youtube', label: 'YouTube', type: 'brand', bg: '#FF0000', initial: 'Y' },
  { key: 'disney', label: 'Disney+', type: 'brand', bg: '#113CCF', initial: 'D' },
  { key: 'apple', label: 'Apple', type: 'brand', bg: '#1d1d1f', initial: 'A' },
  { key: 'amazon', label: 'Amazon', type: 'brand', bg: '#FF9900', initial: 'a' },
  { key: 'icloud', label: 'iCloud', type: 'brand', bg: '#3478F6', initial: 'i' },
  { key: 'gpt', label: 'ChatGPT', type: 'brand', bg: '#10A37F', initial: 'G' },
  { key: 'tv', label: 'subscriptions.iconLabels.tv', type: 'icon', icon: 'tv' },
  { key: 'music', label: 'subscriptions.iconLabels.music', type: 'icon', icon: 'music' },
  { key: 'cloud', label: 'subscriptions.iconLabels.cloud', type: 'icon', icon: 'cloud' },
  { key: 'gamepad', label: 'subscriptions.iconLabels.game', type: 'icon', icon: 'gamepad' },
  { key: 'book', label: 'subscriptions.iconLabels.education', type: 'icon', icon: 'book' },
  { key: 'gym', label: 'subscriptions.iconLabels.fitness', type: 'icon', icon: 'dumbbell' },
  { key: 'newspaper', label: 'subscriptions.iconLabels.news', type: 'icon', icon: 'newspaper' },
  { key: 'generic', label: 'subscriptions.iconLabels.other', type: 'icon', icon: 'repeat' },
];

const ICON_BY_KEY = new Map(SERVICE_ICONS.map((s) => [s.key, s]));

export function getServiceIcon(key: string | null): ServiceIconDef {
  return (key && ICON_BY_KEY.get(key)) || SERVICE_ICONS[SERVICE_ICONS.length - 1];
}

export type ServiceIconProps = {
  iconKey: string | null;
  size?: number;
  /** BrandTile zemini; kâğıt kart üstünde 'white'. */
  surface?: 'paper' | 'white';
};

/** Bir icon_key'i görsele çevirir: marka logosu / monogram (BrandTile) ya da çizgi ikon. */
export function ServiceIcon({ iconKey, size = 48, surface }: ServiceIconProps) {
  const def = getServiceIcon(iconKey);
  return def.type === 'brand' ? (
    <BrandTile brand={def.key} size={size} surface={surface} />
  ) : (
    <BrandTile fallbackIcon={def.icon} size={size} surface={surface} />
  );
}

export type ServiceIconPickerProps = {
  value: string;
  onChange: (key: string) => void;
};

/** İkon seçim grid'i (4 sütun). Seçili olan mürekkep halka ile vurgulu. */
export function ServiceIconPicker({ value, onChange }: ServiceIconPickerProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.grid}>
      {SERVICE_ICONS.map((def) => {
        const active = def.key === value;
        const label = def.type === 'brand' ? def.label : t(def.label);
        return (
          <MotionPressable scaleTo={PRESS_SCALE.icon}
            key={def.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={styles.cell}
            onPress={() => onChange(def.key)}
          >
            <View
              style={[
                styles.iconWrap,
                active && { borderColor: colors.onSurface },
                !active && { borderColor: 'transparent' },
              ]}
            >
              <ServiceIcon iconKey={def.key} size={52} />
            </View>
            <Text
              variant="labelSm"
              color={active ? 'onSurface' : 'onSurfaceVariant'}
              numberOfLines={1}
              style={[styles.label, !active && styles.labelRegular]}
            >
              {label}
            </Text>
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
    rowGap: spacing.lg,
  },
  cell: {
    width: '25%',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  // Seçili halka (maket: 2pt boşluk + 2pt mürekkep) karonun DIŞINDA; yerleşimi 52pt'te tutmak için
  // negatif margin.
  iconWrap: {
    borderRadius: 20,
    borderWidth: 2,
    padding: 2,
    margin: -4,
  },
  label: {
    textAlign: 'center',
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  labelRegular: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
  },
});
