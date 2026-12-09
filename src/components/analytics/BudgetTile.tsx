import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AmountText } from '@/components/ui/AmountText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import { formatCurrency } from '@/lib/format';
import { radii } from '@/theme/tokens';
import { categoryHue, getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { BudgetStatus, Category, Locale } from '@/types';

export type BudgetTileProps = {
  status: BudgetStatus;
  category?: Category;
  locale: Locale;
  onPress: () => void;
};

const RING = 52;
const STROKE = 6;
/** Bu oranın üstünde halka mürekkebe döner (limite yakın, nötr uyarı). */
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
      <Icon name={(icon || 'more-horizontal') as IconName} size={20} color={glyph} strokeWidth={2} />
    </View>
  );
}

/**
 * Kompakt bütçe kartı (2 sütunlu ızgara): solda kullanım halkası (yeşil = sağlıklı, mürekkep = limite
 * yakın, kırmızı = aşıldı), sağda "kaldı"/"aşıldı" çipi; altında ad, büyük kalan (ya da aşılan) tutar
 * ve "harcanan / limit". Tap → düzenleme.
 */
export function BudgetTile({ status, category, locale, onPress }: BudgetTileProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const { budget, spent, remaining, percent, isOver, overAmount } = status;

  const name = category ? categoryLabel(category, t) : t('dashboard.categories.other');
  const ringColor = isOver ? colors.tertiary : percent >= NEAR_LIMIT ? colors.onSurface : colors.secondary;
  // Kullanım yüzdesi olumlu bir anlam taşımaz: çip nötr, yalnızca aşımda kırmızı.
  const chipTone = isOver
    ? getTone('coral', resolved === 'dark')
    : { bg: colors.surfaceContainer, fg: colors.onSurfaceVariant };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <BudgetRing percent={percent} color={ringColor} category={category} />
        <View style={[styles.chip, { backgroundColor: chipTone.bg }]}>
          <Text style={[styles.chipText, { color: chipTone.fg }]} numberOfLines={1}>
            {locale === 'tr' ? `%${Math.round(percent)}` : `${Math.round(percent)}%`}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
          {name}
        </Text>
        <View style={styles.amountRow}>
          <AmountText
            amount={isOver ? overAmount : Math.max(remaining, 0)}
            currency={budget.currency}
            locale={locale}
            size={22}
            color={isOver ? colors.tertiary : colors.onSurface}
            shrinkToFit
            style={styles.amount}
          />
          <Text numberOfLines={1} style={[styles.amountLabel, { color: isOver ? colors.tertiary : colors.secondary }]}>
            {isOver
              ? t('analytics.budgetItem.overShort', { defaultValue: 'aşıldı' })
              : t('analytics.budgetItem.leftShort', { defaultValue: 'kaldı' })}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[styles.sub, { color: colors.onSurfaceVariant }]}
        >
          {(status.converted ? '≈ ' : '') +
            t('analytics.budgetItem.spentOf', {
              spent: formatCurrency(spent, budget.currency, locale),
              total: formatCurrency(budget.amount, budget.currency, locale),
            })}
        </Text>
        {status.otherCurrencyCount ? (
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
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  amount: { flexShrink: 1 },
  amountLabel: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 13 },
  tile: {
    flex: 1,
    minWidth: 0,
    padding: 14,
    borderRadius: 22,
    gap: 14,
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
  chip: {
    flexShrink: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  chipText: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 12,
    lineHeight: 16,
  },
  body: {
    gap: 4,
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
