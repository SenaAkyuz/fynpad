import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { AmountText } from '@/components/ui/AmountText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { paceWarning } from '@/lib/budgets';
import { categoryLabel } from '@/lib/categories';
import { InfoButton } from '@/components/ui/InfoButton';
import { formatCurrency, formatCurrencyWhole } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { categoryHue } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { BudgetStatus, Category, Locale } from '@/types';
import { EASE_OUT, MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type BudgetTileProps = {
  status: BudgetStatus;
  category?: Category;
  locale: Locale;
  onPress: () => void;
  /** Bu kategoriden bugün kalan pay (kuruş). Negatif → bugünkü pay aşıldı. Yoksa satır çizilmez. */
  todayLeftCents?: number | null;
};

const RING = 44;
const STROKE = 4;
/** Bu oranın üstünde "limite yakın" sayılır (halka mürekkep + kısa kelime). */
const NEAR_LIMIT = 85;

/** Bütçe halkası: iz surfaceContainer, dolgu kullanım oranı; ortada kategori hue'sunda ikon. */
function BudgetRing({ percent, color, category }: { percent: number; color: string; category?: Category }) {
  const { colors, resolved } = useTheme();
  const icon = category?.icon;
  const glyph = category
    ? categoryHue(category.color, {
        dark: resolved === 'dark',
        name: category.name,
        isDefault: category.isDefault,
        icon: category.icon,
      }).glyph
    : colors.onSurface;
  const r = (RING - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(Math.max(percent, 0), 100);
  // Açılışta dolgu yayı saat yönünde dönerek yerine oturur (iz tam daire olduğu için yalnız yay
  // hareket eder). Yalnız transform (UI thread): SVG dash değerini Reanimated ile canlandırmak
  // Android'de çizim ↔ olay döngüsüne girip uygulamayı donduruyordu (ANR).
  const reduceMotion = useReducedMotion();
  const spin = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!reduceMotion) spin.set(withTiming(1, { duration: 520, easing: EASE_OUT }));
  }, [reduceMotion, spin]);
  const spinStyle = useAnimatedStyle(() => ({
    // -90°: halka üstten başlar (eski statik ringSvg dönüşü buraya taşındı).
    transform: [{ rotate: `${-90 + (spin.get() - 1) * 120}deg` }],
  }));
  return (
    <View style={styles.ring}>
      <Animated.View style={[styles.ringSvg, spinStyle]}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.surfaceContainer} strokeWidth={STROKE} fill="none" />
        {p > 0 ? (
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={r}
            stroke={color}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - Math.max(p, 3) / 100)}
          />
        ) : null}
      </Svg>
      </Animated.View>
      <Icon name={(icon || 'more-horizontal') as IconName} size={18} color={glyph} strokeWidth={2} />
    </View>
  );
}

/**
 * Kompakt bütçe kartı (2 sütunlu ızgara). Tek birincil rakam: kalan (aşımda aşan) tutar ve hemen
 * yanında etiketi. Tek sakin gösterge: kategori ikonunu saran ince halka (gri; limite yakında
 * mürekkep, aşımda kırmızı). Durum kelimesi yalnızca limite yakın / aşıldığında sağ üstte; yüzde
 * rozeti yok. Altta "harcanan / limit". Tap → düzenleme.
 */
export function BudgetTile({ status, category, locale, onPress, todayLeftCents = null }: BudgetTileProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { budget, spent, remaining, percent, isOver, overAmount } = status;

  const name = category ? categoryLabel(category, t) : t('dashboard.categories.other');
  const near = !isOver && percent >= NEAR_LIMIT;
  const ringColor = isOver ? colors.tertiary : near ? colors.onSurface : colors.onSurfaceVariant;
  const statusWord = isOver
    ? t('analytics.budgetItem.overLimit', { defaultValue: 'Aşıldı' })
    : near
      ? t('analytics.budgetItem.nearLimit', { defaultValue: 'Limite yakın' })
      : null;
  const figure = isOver ? overAmount : Math.max(remaining, 0);
  const figureLabel = isOver
    ? t('analytics.budgetItem.overAmountShort', { defaultValue: 'fazla' })
    : t('analytics.budgetItem.leftShort', { defaultValue: 'kaldı' });
  const converted = !!status.converted;
  // Kurla çevrilmiş harcama içeren özet yaklaşıktır (≈): kuruş gösterilmez, hesap değişmez.
  const money = (v: number) => (converted ? formatCurrencyWhole : formatCurrency)(v, budget.currency, locale);
  // Açıklama ekranda satır olarak durmaz; yalnız (i) içinde.
  const info = converted
    ? t('analytics.budgetItem.convertedNote', { currency: budget.currency })
    : status.otherCurrencyCount
      ? t('analytics.budgetItem.otherCurrency', { count: status.otherCurrencyCount })
      : null;
  const spentOf =
    (converted ? '≈ ' : '') +
    t('analytics.budgetItem.spentOf', { spent: money(spent), total: money(budget.amount) });
  // Bugünkü pay: kalan bütçe ay sonuna kadar günlere bölünür ("Bugün harcanabilir"in bu kategoriden
  // gelen kısmı). Ay bütçesi aşıldıysa gösterilmez (pay 0, durum zaten "Aşıldı").
  const todayText =
    todayLeftCents === null || isOver
      ? null
      : todayLeftCents < 0
        ? t('analytics.budgetItem.todayOver', { amount: money(fromCents(-todayLeftCents)) })
        : t('analytics.budgetItem.today', { amount: money(fromCents(todayLeftCents)) });
  // Tempo: henüz aşılmadı ama bu hızla ay sonunda aşılacak → tek satır tahmin.
  const projected = paceWarning(status);
  const paceText =
    projected !== null ? t('analytics.budgetItem.pace', { amount: formatCurrencyWhole(projected, budget.currency, locale) }) : null;

  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={[name, statusWord, `${formatCurrency(figure, budget.currency, locale)} ${figureLabel}`, todayText, spentOf, paceText]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <BudgetRing percent={percent} color={ringColor} category={category} />
        {statusWord ? (
          <Text numberOfLines={1} style={[styles.status, { color: isOver ? colors.tertiary : colors.onSurface }]}>
            {statusWord}
          </Text>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurfaceVariant }]}>
          {name}
        </Text>
        <View style={styles.amountRow}>
          <AmountText
            amount={figure}
            currency={budget.currency}
            locale={locale}
            size={20}
            color={isOver ? colors.tertiary : colors.onSurface}
            dimColor={isOver ? colors.tertiary : undefined}
            shrinkToFit
            hideDecimals={converted}
            style={styles.amount}
          />
          <Text
            numberOfLines={1}
            style={[styles.amountLabel, { color: isOver ? colors.tertiary : colors.onSurfaceVariant }]}
          >
            {figureLabel}
          </Text>
        </View>
        {todayText ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[
              styles.sub,
              styles.today,
              { color: todayLeftCents !== null && todayLeftCents < 0 ? colors.tertiary : colors.onSurface },
            ]}
          >
            {todayText}
          </Text>
        ) : null}
        <View style={styles.subRow}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[styles.sub, styles.subText, { color: colors.onSurfaceVariant }]}
          >
            {spentOf}
          </Text>
          {info ? <InfoButton title={name} body={info} size={13} /> : null}
        </View>
        {paceText ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[styles.sub, { color: colors.tertiary }]}
          >
            {paceText}
          </Text>
        ) : null}
      </View>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  today: { fontFamily: 'Geist_500Medium', fontWeight: '500' },
  subText: { flexShrink: 1 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  amount: { flexShrink: 1 },
  amountLabel: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13 },
  tile: {
    flex: 1,
    minWidth: 0,
    padding: 14,
    borderRadius: 20,
    gap: 12,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  ring: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSvg: {
    position: 'absolute',
  },
  status: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'right',
  },
  body: {
    gap: 2,
  },
  name: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 14,
    lineHeight: 19,
  },
  sub: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
});
