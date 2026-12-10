import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { TRANSACTION_ROW_INSET, TransactionItem } from '@/components/dashboard/TransactionItem';
import { AmountText } from '@/components/ui/AmountText';
import { Text } from '@/components/ui/Text';
import { fromISODate, intlDateLocale, toISODate } from '@/lib/format';
import { useTheme } from '@/theme/useTheme';
import type { Category, Currency, Locale, Transaction } from '@/types';
import { SwipeableTransactionRow } from '@/components/dashboard/SwipeableTransactionRow';

export type TransactionDay = { date: string; items: Transaction[] };

/** İşlemleri güne göre gruplar; günler yeniden eskiye, gün içi sıra korunur. */
export function groupTransactionsByDay(items: Transaction[]): TransactionDay[] {
  const groups = new Map<string, Transaction[]>();
  for (const tx of items) {
    const arr = groups.get(tx.date);
    if (arr) {
      arr.push(tx);
    } else {
      groups.set(tx.date, [tx]);
    }
  }
  return Array.from(groups.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({ date, items: list }));
}

/**
 * Gün başlığı: "Bugün" / "Dün" / "7 Aralık Pazartesi" (en: "Monday, December 7").
 * Başka yılsa yıl eklenir.
 */
export function formatDayLabel(date: string, locale: Locale): string {
  const today = toISODate(new Date());
  if (date === today) return locale === 'tr' ? 'Bugün' : 'Today';
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (date === toISODate(y)) return locale === 'tr' ? 'Dün' : 'Yesterday';
  const target = fromISODate(date);
  const sameYear = target.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(intlDateLocale(locale), {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(target);
}

/** Günün para birimi başına net toplamı (farklı para birimleri toplanmaz). */
export function dayNets(items: Transaction[]): { currency: Currency; net: number }[] {
  const nets = new Map<Currency, number>();
  for (const tx of items) {
    const signed = tx.kind === 'income' ? tx.amount : -tx.amount;
    nets.set(tx.currency, (nets.get(tx.currency) ?? 0) + signed);
  }
  return Array.from(nets.entries()).map(([currency, net]) => ({ currency, net }));
}

/** Gün başlık satırı: solda gün adı, sağda (tek para birimindeyse) günün soluk neti. */
export function DayHeader({
  date,
  items,
  locale,
}: {
  date: string;
  items: Transaction[];
  locale: Locale;
}) {
  const { colors } = useTheme();
  const nets = dayNets(items);
  // Günün neti yalnızca tek para biriminde gösterilir. Farklı para birimlerindeki netleri alt alta
  // dizmek ("+₺ / −$ / −€") gelir ve gider satırları gibi okunuyor, kafa karıştırıyordu.
  // Tek işlemli günde başlıktaki net, satırdaki tutarın aynısı olur; tekrar etmesin.
  const net = items.length > 1 && nets.length === 1 && nets[0].net !== 0 ? nets[0] : null;
  return (
    <View style={styles.header}>
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.dayLabel, { color: colors.onSurfaceVariant }]}>
        {formatDayLabel(date, locale)}
      </Text>
      {net ? (
        <AmountText
          amount={net.net}
          currency={net.currency}
          locale={locale}
          size={13}
          weight="500"
          signed
          color={colors.onSurfaceVariant}
          dimColor={colors.onSurfaceVariant}
        />
      ) : null}
    </View>
  );
}

export type TransactionDayCardProps = {
  day: TransactionDay;
  categoryById: Map<string, Category>;
  locale: Locale;
  onPressItem: (tx: Transaction) => void;
};

/** Bir günün beyaz yuvarlak kartı: gün başlığı + satırlar (ikon hizasından ince ayırıcılar). */
export function TransactionDayCard({ day, categoryById, locale, onPressItem }: TransactionDayCardProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceContainerLowest }]}>
      <DayHeader date={day.date} items={day.items} locale={locale} />
      {day.items.map((tx, i) => (
        <Fragment key={tx.id}>
          {i > 0 ? <RowDivider /> : null}
          <SwipeableTransactionRow transaction={tx} onEdit={() => onPressItem(tx)}>
            <TransactionItem
              transaction={tx}
              category={categoryById.get(tx.categoryId)}
              locale={locale}
              onPress={() => onPressItem(tx)}
            />
          </SwipeableTransactionRow>
        </Fragment>
      ))}
      <View style={styles.cardFoot} />
    </View>
  );
}

/** Satırlar arası ayırıcı (kart içinde, ikon hizasından). */
export function RowDivider() {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surfaceContainerLowest }}>
      <View style={[styles.divider, { backgroundColor: colors.surfaceContainerHigh }]} />
    </View>
  );
}

export const DAY_CARD_RADIUS = 20;

const styles = StyleSheet.create({
  card: {
    borderRadius: DAY_CARD_RADIUS,
    overflow: 'hidden',
  },
  cardFoot: {
    height: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 0,
  },
  dayLabel: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    marginLeft: TRANSACTION_ROW_INSET,
  },
});
