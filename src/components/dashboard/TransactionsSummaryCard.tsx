import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Text } from '@/components/ui/Text';
import { dominantCurrency } from '@/lib/currencyScope';
import { fromCents, toCents } from '@/lib/money';
import { radii } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale, Transaction } from '@/types';

export type TransactionsSummary = {
  currency: Currency;
  incomeCents: number;
  expenseCents: number;
  /** Özete girmeyen, başka para birimindeki işlem sayısı. */
  otherCount: number;
};

/**
 * Listelenen işlemlerin tek para birimindeki özeti. Para birimleri asla toplanmaz:
 * tercih sırası `preferred` (filtre / hesap), sonra listede en çok kaydı olan (eşitlikte ana
 * para birimi). Böylece ₺ ağırlıklı listenin üstünde € net görünmez; kalanlar notta sayılır.
 */
export function summarizeTransactions(
  items: Transaction[],
  main: Currency,
  preferred?: Currency | null
): TransactionsSummary | null {
  if (items.length === 0) return null;
  const has = (c: Currency) => items.some((tx) => tx.currency === c);
  const countOf = (c: Currency) => items.filter((tx) => tx.currency === c).length;
  const dominant = dominantCurrency(items) ?? main;
  const currency =
    (preferred && has(preferred) ? preferred : null) ??
    (countOf(main) === countOf(dominant) ? main : dominant);
  let incomeCents = 0;
  let expenseCents = 0;
  let otherCount = 0;
  for (const tx of items) {
    if (tx.currency !== currency) {
      otherCount += 1;
    } else if (tx.kind === 'income') {
      incomeCents += toCents(tx.amount);
    } else {
      expenseCents += toCents(tx.amount);
    }
  }
  return { currency, incomeCents, expenseCents, otherCount };
}

/**
 * İşlemler ekranının üst özeti: mürekkep kart, net tutar, yeşil gelir / coral gider ve
 * ikisinin oranını gösteren ince çubuk. Filtreler değiştikçe güncellenir.
 */
export function TransactionsSummaryCard({
  items,
  main,
  preferred,
  locale,
}: {
  items: Transaction[];
  main: Currency;
  preferred?: Currency | null;
  locale: Locale;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const s = useMemo(() => summarizeTransactions(items, main, preferred), [items, main, preferred]);
  if (!s) return null;

  // Kart her iki temada da koyu (hero) olduğu için koyu tema tonları kullanılır.
  const green = getTone('green', true).fg;
  const coral = getTone('coral', true).fg;
  const net = s.incomeCents - s.expenseCents;
  const total = s.incomeCents + s.expenseCents;
  const incomeShare = total > 0 ? s.incomeCents / total : 0;

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
        {t('transactions.summary.net', { currency: s.currency })}
      </Text>
      <AmountText
        amount={fromCents(net)}
        currency={s.currency}
        locale={locale}
        size={34}
        signed={net !== 0}
        color={colors.onHero}
        dimColor={colors.onHeroVariant}
      />

      {total > 0 ? (
        <View style={[styles.bar, { backgroundColor: colors.heroContainer }]}>
          {incomeShare > 0 ? (
            <View style={[styles.barPart, { flex: incomeShare, backgroundColor: green }]} />
          ) : null}
          {incomeShare < 1 ? (
            <View style={[styles.barPart, { flex: 1 - incomeShare, backgroundColor: coral }]} />
          ) : null}
        </View>
      ) : null}

      <View style={styles.stats}>
        <Stat label={t('transactions.filters.income')} cents={s.incomeCents} color={green} sign={1} currency={s.currency} locale={locale} />
        <Stat label={t('transactions.filters.expense')} cents={s.expenseCents} color={coral} sign={-1} currency={s.currency} locale={locale} />
      </View>

      {s.otherCount > 0 ? (
        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
          {t('transactions.summary.otherCurrencies', { count: s.otherCount })}
        </Text>
      ) : null}
    </View>
  );
}

function Stat({
  label,
  cents,
  color,
  sign,
  currency,
  locale,
}: {
  label: string;
  cents: number;
  color: string;
  sign: 1 | -1;
  currency: Currency;
  locale: Locale;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.stat}>
      <View style={styles.statHead}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
          {label}
        </Text>
      </View>
      <AmountText
        amount={fromCents(sign * cents)}
        currency={currency}
        locale={locale}
        size={16}
        weight="600"
        signed={cents !== 0}
        color={color}
        dimColor={color}
        shrinkToFit
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.xl, padding: 20, gap: 6 },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2, marginTop: 8 },
  barPart: { height: 6, borderRadius: 3 },
  stats: { flexDirection: 'row', gap: 16, marginTop: 8 },
  stat: { flex: 1, gap: 2 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
