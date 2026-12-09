import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AmountText } from '@/components/ui/AmountText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import { formatCurrency, roundToWholeUnits } from '@/lib/format';
import { categoryHue } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { BudgetStatus, Category, Locale } from '@/types';

export type BudgetTileProps = {
  status: BudgetStatus;
  category?: Category;
  locale: Locale;
  onPress: () => void;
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
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING} style={styles.ringSvg}>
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
export function BudgetTile({ status, category, locale, onPress }: BudgetTileProps) {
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
  // Kurla çevrilmiş harcama yaklaşık bir değerdir: kuruş gösterilmez, başında "≈" olur.
  const converted = !!status.converted;
  const money = (v: number) =>
    converted
      ? formatCurrency(roundToWholeUnits(v, budget.currency), budget.currency, locale).replace(/[.,]\d+(?=\D*$)/, '')
      : formatCurrency(v, budget.currency, locale);
  const spentOf =
    (converted ? '≈ ' : '') +
    t('analytics.budgetItem.spentOf', { spent: money(spent), total: money(budget.amount) });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, statusWord, `${formatCurrency(figure, budget.currency, locale)} ${figureLabel}`, spentOf]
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
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[styles.sub, { color: colors.onSurfaceVariant }]}
        >
          {spentOf}
        </Text>
        {converted ? (
          <Text numberOfLines={2} style={[styles.sub, { color: colors.onSurfaceVariant }]}>
            {t('analytics.budgetItem.convertedNote')}
          </Text>
        ) : status.otherCurrencyCount ? (
          // Ücretsiz: başka para birimindeki harcama bu bütçeye sayılmadı (sessizce yok sayılmaz).
          <Text numberOfLines={2} style={[styles.sub, { color: colors.onSurfaceVariant }]}>
            {t('analytics.budgetItem.otherCurrency', { count: status.otherCurrencyCount })}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
    transform: [{ rotate: '-90deg' }],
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
