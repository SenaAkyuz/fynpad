import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { darkColors } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type CurrencyLine = { currency: Currency; amount: number };

/**
 * "Tümü" görünümünde (ücretsiz) her para biriminin toplamı ayrı satırda, çevrilmeden ve kuruşuyla.
 * İlk satır ana boyutta, diğerleri daha küçük; Hesaplar ekranındaki koyu kartla aynı düzen.
 */
export function CurrencyTotalLines({
  lines,
  locale,
  size,
  signed = false,
  tone = 'hero',
}: {
  lines: CurrencyLine[];
  locale: Locale;
  size: number;
  signed?: boolean;
  tone?: 'hero' | 'light';
}) {
  const { colors } = useTheme();
  const color = tone === 'hero' ? colors.onHero : colors.onSurface;
  const dim = tone === 'hero' ? darkColors.outline : colors.onSurfaceVariant;
  return (
    <View style={styles.stack}>
      {lines.map((l, i) => (
        <AmountText
          key={l.currency}
          amount={l.amount}
          currency={l.currency}
          locale={locale}
          size={i === 0 ? size : Math.max(15, Math.round(size * 0.62))}
          signed={signed}
          color={color}
          dimColor={dim}
          shrinkToFit
        />
      ))}
    </View>
  );
}

/** Ayrı toplamların altında: tek (kurla çevrilmiş) toplam Premium'da. Dokununca Premium ekranı. */
export function CombinedTotalUpsell({ onPress, tone = 'hero' }: { onPress: () => void; tone?: 'hero' | 'light' }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fg = tone === 'hero' ? colors.onHeroVariant : colors.onSurfaceVariant;
  return (
    <MotionPressable scaleTo={PRESS_SCALE.row}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10 }}
      style={({ pressed }) => [styles.upsell, pressed && styles.pressed]}
    >
      <Icon name="lock" size={12} color={fg} strokeWidth={2.2} />
      <Text variant="labelSm" style={{ color: fg }}>
        {t('currencies.combinedUpsell')}
      </Text>
    </MotionPressable>
  );
}

/** Kayıtlarda görünen para birimlerinin toplamları, seçici sırasıyla; hiç kayıt yoksa ana para birimi 0. */
export function linesFor<T extends { currency: Currency }>(
  items: readonly T[],
  order: readonly Currency[],
  fallback: Currency,
  sum: (items: T[], currency: Currency) => number
): CurrencyLine[] {
  const present = new Set(items.map((i) => i.currency));
  const out = order
    .filter((c) => present.has(c))
    .map((c) => ({ currency: c, amount: sum(items.filter((i) => i.currency === c), c) }));
  return out.length ? out : [{ currency: fallback, amount: 0 }];
}

const styles = StyleSheet.create({
  stack: { gap: 4 },
  upsell: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 8 },
  pressed: { opacity: 0.6 },
});
