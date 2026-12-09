import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { InfoButton } from '@/components/ui/InfoButton';
import { Text } from '@/components/ui/Text';
import { useFxSeries } from '@/hooks/useCurrencyView';
import { distinctCurrencies } from '@/lib/currencyScope';
import { useEntitlement } from '@/lib/entitlements';
import { formatAbsoluteDate, formatCurrency } from '@/lib/format';
import { convertTransactions } from '@/lib/fxHistory';
import { fromCents } from '@/lib/money';
import { summarizeTransactions } from '@/lib/transactionsSummary';
import { radii } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale, Transaction } from '@/types';

/**
 * İşlemler ekranının üst özeti: mürekkep kart, net tutar, yeşil gelir / coral gider ve
 * ikisinin oranını gösteren ince çubuk. Filtreler değiştikçe güncellenir. Para birimi kuralı
 * ana sayfa/analizle aynı: seçili para birimi → onun toplamı; "Tümü" → ücretsizde para birimi
 * başına ayrı satırlar, Premium'da işlem tarihindeki ECB kuruyla ana para biriminde "≈" toplam.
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
  const premium = useEntitlement('fx.convertedTotals');

  // Kur serisi yalnızca Premium "Tümü"de ve liste gerçekten karışıkken istenir.
  const currencies = useMemo(() => distinctCurrencies(items), [items]);
  const needsFx =
    premium && currencies.length >= 2 && !(preferred && currencies.includes(preferred));
  const range = useMemo(() => {
    let from = '';
    let to = '';
    for (const tx of items) {
      if (!from || tx.date < from) from = tx.date;
      if (!to || tx.date > to) to = tx.date;
    }
    return { from, to };
  }, [items]);
  const fxCurrencies = useMemo(
    () => (currencies.includes(main) ? currencies : [...currencies, main]),
    [currencies, main]
  );
  const series = useFxSeries(range.from, range.to, fxCurrencies, needsFx);
  const converted = useMemo(
    () => (needsFx && series.data ? convertTransactions(items, main, series.data) : null),
    [needsFx, series.data, items, main]
  );

  const s = useMemo(
    () => summarizeTransactions({ items, main, preferred, converted }),
    [items, main, preferred, converted]
  );
  if (!s) return null;

  // Kur bekleniyor: dönüştürülmüş kartın aynı yerleşimi, rakam yerine iskelet. Para birimi
  // satırlarından tek toplama "atlama" olmaz ve geçici/yanlış bir toplam asla gösterilmez.
  if (needsFx && !series.data && !series.isError) {
    return (
      <View
        style={[styles.card, { backgroundColor: colors.hero }]}
        accessible
        accessibilityLabel={t('currencies.fxLoading')}
        accessibilityState={{ busy: true }}
      >
        <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
          {t('transactions.summary.netApprox', { currency: main })}
        </Text>
        <View style={[styles.skelAmount, { backgroundColor: colors.heroContainer }]} />
        <View style={[styles.bar, { backgroundColor: colors.heroContainer }]} />
        <View style={styles.stats}>
          {(['income', 'expense'] as const).map((k) => (
            <View key={k} style={styles.stat}>
              <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                {t(`transactions.filters.${k}`)}
              </Text>
              <View style={[styles.skelStat, { backgroundColor: colors.heroContainer }]} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (s.mode === 'perCurrency') {
    // Kur alınamadı (Premium) → toplam uydurulmaz; para birimi başına doğru tutarlar + uyarı.
    const note = needsFx && series.isError ? t('currencies.fxFailed') : undefined;
    return (
      <View style={[styles.card, { backgroundColor: colors.hero }]}>
        <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
          {t('transactions.summary.netByCurrency')}
        </Text>
        {s.rows.map((row) => {
          const net = row.incomeCents - row.expenseCents;
          return (
            <View
              key={row.currency}
              style={styles.currencyRow}
              accessible
              accessibilityLabel={`${row.currency}, ${formatCurrency(fromCents(net), row.currency, locale)}`}
            >
              <Text variant="labelMd" style={[styles.currencyCode, { color: colors.onHeroVariant }]}>
                {row.currency}
              </Text>
              <Text variant="labelSm" style={[styles.flex, { color: colors.onHeroVariant }]} numberOfLines={1}>
                {`+${formatCurrency(fromCents(row.incomeCents), row.currency, locale)} · −${formatCurrency(fromCents(row.expenseCents), row.currency, locale)}`}
              </Text>
              <AmountText
                amount={fromCents(net)}
                currency={row.currency}
                locale={locale}
                size={18}
                weight="600"
                signed={net !== 0}
                color={colors.onHero}
                dimColor={colors.onHeroVariant}
              />
            </View>
          );
        })}
        {note ? (
          <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
            {note}
          </Text>
        ) : null}
      </View>
    );
  }

  // Kart her iki temada da koyu (hero) olduğu için koyu tema tonları kullanılır.
  const green = getTone('green', true).fg;
  const coral = getTone('coral', true).fg;
  const net = s.incomeCents - s.expenseCents;
  const total = s.incomeCents + s.expenseCents;
  const incomeShare = total > 0 ? s.incomeCents / total : 0;
  const approx = s.mode === 'converted';
  const skipped = s.mode === 'single' ? s.otherCount : s.missing;

  return (
    <View style={[styles.card, { backgroundColor: colors.hero }]}>
      <View style={styles.labelRow}>
        <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
          {t(approx ? 'transactions.summary.netApprox' : 'transactions.summary.net', {
            currency: s.currency,
          })}
        </Text>
        {/* Kur ve kapsam açıklaması ekranda satır olarak durmaz; yalnız (i) içinde. */}
        {(s.mode === 'converted' && s.rateDate) || skipped > 0 ? (
          <InfoButton
            title={t(approx ? 'transactions.summary.netApprox' : 'transactions.summary.net', {
              currency: s.currency,
            })}
            body={[
              s.mode === 'converted' && s.rateDate
                ? t('currencies.approxNote', { date: formatAbsoluteDate(s.rateDate, locale) })
                : null,
              skipped > 0 ? t('transactions.summary.otherCurrencies', { count: skipped }) : null,
            ]
              .filter(Boolean)
              .join('\n\n')}
            color={colors.onHeroVariant}
            size={14}
          />
        ) : null}
      </View>
      <AmountText
        amount={fromCents(net)}
        currency={s.currency}
        locale={locale}
        size={34}
        signed={net !== 0}
        color={colors.onHero}
        dimColor={colors.onHeroVariant}
        hideDecimals={approx}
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
        <Stat label={t('transactions.filters.income')} cents={s.incomeCents} color={green} sign={1} currency={s.currency} locale={locale} approx={approx} />
        <Stat label={t('transactions.filters.expense')} cents={s.expenseCents} color={coral} sign={-1} currency={s.currency} locale={locale} approx={approx} />
      </View>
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
  approx = false,
}: {
  label: string;
  cents: number;
  color: string;
  sign: 1 | -1;
  currency: Currency;
  locale: Locale;
  approx?: boolean;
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
        hideDecimals={approx}
        shrinkToFit
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.xl, padding: 20, gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // İskelet ölçüleri dönüştürülmüş kartla aynı (34pt tutar, 16pt istatistik) → yükleme sonrası kayma yok.
  skelAmount: { height: 40, width: '58%', borderRadius: 10, marginVertical: 1 },
  skelStat: { height: 20, width: '70%', borderRadius: 6, marginTop: 2 },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2, marginTop: 8 },
  barPart: { height: 6, borderRadius: 3 },
  stats: { flexDirection: 'row', gap: 16, marginTop: 8 },
  stat: { flex: 1, gap: 2 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  currencyCode: { minWidth: 36 },
  flex: { flex: 1 },
});
