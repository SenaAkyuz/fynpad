import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/tokens';
import { categoryHue } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import { categoryLabel } from '@/lib/categories';
import type { Category, CategoryKind } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/** Seed'deki "Abonelikler" kategorisinin i18n-bağımsız sabit name key'i (bkz. 0002 migration). */
const SUBSCRIPTIONS_CATEGORY_NAME = 'dashboard.categories.subscriptions';

/** Seçili karonun rengi 160 ms'de geçer (Reanimated CSS geçişi, UI iş parçacığında). */
const TILE_TRANSITION = {
  transitionProperty: 'backgroundColor',
  transitionDuration: '160ms',
  transitionTimingFunction: 'ease-out',
} as const;

export type CategoryPickerProps = {
  categories: Category[];
  kind: CategoryKind;
  value: string;
  onChange: (categoryId: string) => void;
  /** Verilirse ızgaranın sonunda "+ yeni kategori" hücresi çıkar; verilmezse hücre yok. */
  onAddPress?: () => void;
  /**
   * Verilirse "Abonelikler" kategorisi normal seçim yerine bu callback'i tetikler (Quick Add'de
   * subscription-edit modal'ını açmak için) ve sağ üstte ↗ rozeti gösterilir. Verilmezse abonelik
   * kategorisi diğerleri gibi normal seçilir (transaction-edit / recurring / filtre ekranları).
   */
  onSubscriptionPress?: () => void;
  /**
   * Verilirse kullanıcının oluşturduğu kategoriye uzun basmak bu callback'i çağırır (düzenleme
   * sheet'ini açmak için). Silme yalnızca o sheet'te, açık onayla yapılır; ızgarada uzun basış
   * hiçbir zaman kategori silmez. Varsayılan kategorilerde uzun basış bir şey yapmaz.
   */
  onEditPress?: (category: Category) => void;
  /**
   * Verilirse ızgara kısa başlar: en sık kullanılan kategoriler (usage'a göre) bu kadar hücrede,
   * son hücre "Tümü". Tümü aynı yerde genişler; ayrı panel açılmaz. Seçili kategori hep görünür.
   */
  limit?: number;
  /** Kategori kimliği → kullanım sayısı (sıralama için). */
  usage?: Record<string, number>;
};

/**
 * Kategori grid (QuickAdd maketi): 4 sütun, 52pt nötr daire (#EDEEF0 + 22pt kategori hue'sunda ikon) + 12pt
 * etiket. Seçili kategori lime zemin + kalın mürekkep etiket. Son slot kesik çizgili "+" (yeni
 * kategori). Custom kategoriye uzun basış (onEditPress verilmişse) düzenleme sheet'ini açar.
 */
export function CategoryPicker({
  categories,
  kind,
  value,
  onChange,
  onAddPress,
  onSubscriptionPress,
  onEditPress,
  limit,
  usage,
}: CategoryPickerProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  const [expanded, setExpanded] = useState(false);
  const reduceMotion = useReducedMotion();

  const all = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  // Kısa görünüm: sık kullanılanlar önce (eşitlikte mevcut sıra), seçili olan dışarıda kalmaz.
  const collapsible = limit != null && all.length + (onAddPress ? 1 : 0) > limit;
  const items = useMemo(() => {
    if (!collapsible || expanded) return all;
    const ranked = all
      .map((c, i) => ({ c, i, n: usage?.[c.id] ?? 0 }))
      .sort((a, b) => b.n - a.n || a.i - b.i)
      .map((x) => x.c);
    const room = limit! - 1;
    const top = ranked.slice(0, room);
    const sel = all.find((c) => c.id === value);
    if (sel && !top.includes(sel)) top[room - 1] = sel;
    return top;
  }, [all, collapsible, expanded, usage, limit, value]);

  return (
    <View style={styles.grid}>
      {items.map((category) => {
        // Abonelik kategorisi: callback verilmişse seçilmez, subscription-edit'i açan giriş noktasıdır.
        const isSubEntry = !!onSubscriptionPress && category.name === SUBSCRIPTIONS_CATEGORY_NAME;
        const active = !isSubEntry && category.id === value;
        const editable = !!onEditPress && !category.isDefault;
        const hue = categoryHue(category.color, {
          dark,
          name: category.name,
          isDefault: category.isDefault,
          icon: category.icon,
        });
        return (
          <MotionPressable scaleTo={PRESS_SCALE.icon}
            key={category.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityActions={
              editable ? [{ name: 'longpress', label: t('categoryEdit.editTitle') }] : undefined
            }
            onAccessibilityAction={
              editable
                ? (e) => {
                    if (e.nativeEvent.actionName === 'longpress') onEditPress?.(category);
                  }
                : undefined
            }
            style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
            onPress={() => (isSubEntry ? onSubscriptionPress!() : onChange(category.id))}
            onLongPress={editable ? () => onEditPress?.(category) : undefined}
          >
            <View style={styles.iconWrap}>
              {/* Seçim rengi bir anda değil, kısa bir geçişle değişir (durum bildirimi). */}
              <Animated.View
                style={[
                  styles.tile,
                  { backgroundColor: active ? colors.accent : hue.bg },
                  reduceMotion ? null : TILE_TRANSITION,
                ]}
              >
                <Icon
                  name={(category.icon || 'more-horizontal') as IconName}
                  size={22}
                  color={active ? colors.onAccent : hue.glyph}
                  strokeWidth={1.9}
                />
              </Animated.View>
              {isSubEntry ? (
                <View style={[styles.entryBadge, { backgroundColor: colors.onSurface }]}>
                  <Icon name="arrow-up-right" size={12} color={colors.surfaceContainerLowest} strokeWidth={2.5} />
                </View>
              ) : null}
            </View>
            <Text
              variant="labelSm"
              color={active ? 'onSurface' : 'onSurfaceVariant'}
              numberOfLines={1}
              style={[styles.label, active && styles.labelActive]}
            >
              {categoryLabel(category, t)}
            </Text>
          </MotionPressable>
        );
      })}

      {/* Kısa görünümde son hücre: tüm kategorileri aynı yerde aç / geri topla. */}
      {collapsible ? (
        <MotionPressable scaleTo={PRESS_SCALE.icon}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? t('quickAdd.fewerCategories') : t('quickAdd.allCategories')}
          style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
          onPress={() => setExpanded((v) => !v)}
        >
          <View style={[styles.tile, { backgroundColor: colors.surfaceContainer }]}>
            <Icon
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={20}
              color={colors.onSurfaceVariant}
              strokeWidth={1.9}
            />
          </View>
          <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1} style={styles.label}>
            {expanded ? t('quickAdd.fewerCategories') : t('quickAdd.allCategories')}
          </Text>
        </MotionPressable>
      ) : null}

      {/* + yeni kategori (yalnızca ekleme akışı bağlıysa; ölü buton gösterilmez). Kısa görünümde
          "Tümü" içinde açılır. */}
      {onAddPress && (!collapsible || expanded) ? (
        <MotionPressable scaleTo={PRESS_SCALE.icon}
          accessibilityRole="button"
          accessibilityLabel={t('quickAdd.addCategory')}
          style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
          onPress={onAddPress}
        >
          <View style={[styles.addBox, { borderColor: colors.outline }]}>
            <Icon name="plus" size={22} color={colors.onSurfaceVariant} strokeWidth={1.9} />
          </View>
          <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1} style={styles.label}>
            {t('quickAdd.addCategory')}
          </Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

const ICON_SIZE = 52;

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.md + 2,
  },
  cell: {
    width: '25%',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: 2,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  iconWrap: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  tile: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBox: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  entryBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
  labelActive: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
});
