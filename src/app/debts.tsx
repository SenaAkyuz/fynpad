import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useDebtPayments, useDebts } from '@/hooks/useDebts';
import { debtRemainingCents, debtTotalsByCurrency, paidByDebt } from '@/lib/debts';
import { formatShortDate, toISODate } from '@/lib/format';
import { fromCents, toCents } from '@/lib/money';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { getTone } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Locale } from '@/types';
import type { Debt, DebtDirection } from '@/types/debt';
import { useRouter } from '@/lib/navigation';

/**
 * Borç ve alacak: yöne göre (alacaklarım / borçlarım) açık kayıtlar, para birimi başına kalan
 * toplam ve kapananlar. Gelir/gider değildir; raporlara girmez.
 */
export default function DebtsScreen() {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const { data: debts = [], isLoading } = useDebts();
  const { data: payments = [] } = useDebtPayments();
  const [direction, setDirection] = useState<DebtDirection>('lent');
  const dirTone = getTone(direction === 'lent' ? 'green' : 'coral', resolved === 'dark');
  const [showClosed, setShowClosed] = useState(false);

  const paid = useMemo(() => paidByDebt(payments), [payments]);
  const ofDirection = debts.filter((d) => d.direction === direction);
  const open = ofDirection
    .filter((d) => debtRemainingCents(d, paid) > 0)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const closed = ofDirection.filter((d) => debtRemainingCents(d, paid) === 0);
  const totals = debtTotalsByCurrency(ofDirection, payments);
  const today = toISODate(new Date());

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title={t('debts.title')}
          subtitle={t('debts.subtitle')}
          right={
            <IconButton
              icon="plus"
              accessibilityLabel={t('debts.add')}
              onPress={() => router.push({ pathname: '/debt-edit', params: { direction } })}
            />
          }
        />
        <View style={styles.content}>
          <SegmentedControl
            options={[
              { value: 'lent', label: t('debts.lentTab') },
              { value: 'borrowed', label: t('debts.borrowedTab') },
            ]}
            value={direction}
            onChange={(v) => setDirection(v as DebtDirection)}
          />

          {isLoading && debts.length === 0 ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : open.length === 0 && closed.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: colors.surfaceContainerLowest }]}>
              <CategoryIcon icon="users" tone={direction === 'lent' ? 'green' : 'coral'} size={48} />
              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.centered}>
                {t(direction === 'lent' ? 'debts.emptyLent' : 'debts.emptyBorrowed')}
              </Text>
              <Button
                label={t('debts.add')}
                variant="secondary"
                icon="plus"
                onPress={() => router.push({ pathname: '/debt-edit', params: { direction } })}
              />
            </View>
          ) : (
            <>
              {totals.length > 0 ? (
                <View style={[styles.hero, { backgroundColor: dirTone.bg }]}>
                  {totals.map((tot, i) => (
                    <View key={tot.currency} style={i > 0 && styles.heroGap}>
                      <Text variant="labelMd" style={{ color: dirTone.fg }}>
                        {`${t(direction === 'lent' ? 'debts.totalLent' : 'debts.totalBorrowed')}, ${tot.currency}`}
                      </Text>
                      <AmountText
                        amount={fromCents(
                          direction === 'lent' ? tot.receivableCents : tot.payableCents
                        )}
                        currency={tot.currency}
                        locale={locale}
                        size={i === 0 ? 40 : 28}
                        color={colors.onSurface}
                        dimColor={colors.onSurfaceVariant}
                      />
                    </View>
                  ))}
                </View>
              ) : null}

              {open.length > 0 ? (
                <ListGroup inset={spacing.lg + 40 + spacing.md}>
                  {open.map((d) => (
                    <DebtRow
                      key={d.id}
                      debt={d}
                      remainingCents={debtRemainingCents(d, paid)}
                      paidCents={paid.get(d.id) ?? 0}
                      today={today}
                      locale={locale}
                      onPress={() => router.push(`/debt-edit?id=${d.id}`)}
                    />
                  ))}
                </ListGroup>
              ) : null}

              {closed.length > 0 ? (
                <View style={styles.closed}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowClosed((v) => !v)}
                    style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
                  >
                    <Text variant="labelMd" color="onSurfaceVariant">
                      {`${t(showClosed ? 'debts.hideClosed' : 'debts.showClosed')} (${closed.length})`}
                    </Text>
                    <Icon
                      name={showClosed ? 'chevron-down' : 'chevron-right'}
                      size={16}
                      color={colors.onSurfaceVariant}
                    />
                  </Pressable>
                  {showClosed ? (
                    <ListGroup inset={spacing.lg + 40 + spacing.md}>
                      {closed.map((d) => (
                        <DebtRow
                          key={d.id}
                          debt={d}
                          remainingCents={0}
                          paidCents={paid.get(d.id) ?? 0}
                          today={today}
                          locale={locale}
                          onPress={() => router.push(`/debt-edit?id=${d.id}`)}
                        />
                      ))}
                    </ListGroup>
                  ) : null}
                </View>
              ) : null}

              <Text variant="labelSm" color="onSurfaceVariant" style={styles.footnote}>
                {t('debts.notCounted')}
              </Text>
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function DebtRow({
  debt,
  remainingCents,
  paidCents,
  today,
  locale,
  onPress,
}: {
  debt: Debt;
  remainingCents: number;
  paidCents: number;
  today: string;
  locale: Locale;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const settled = remainingCents === 0;
  const overdue = !settled && !!debt.dueDate && debt.dueDate < today;
  const parts: string[] = [];
  if (settled) parts.push(t('debts.settled'));
  else if (debt.dueDate)
    parts.push(
      t(overdue ? 'debts.overdue' : 'debts.dueOn', { date: formatShortDate(debt.dueDate, locale) })
    );
  else parts.push(t('debts.noDue'));
  if (!settled && paidCents > 0) parts.push(t('debts.partiallyPaid'));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${debt.personName}, ${parts.join(', ')}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <CategoryIcon icon="user" tone={debt.direction === 'lent' ? 'green' : 'neutral'} size={40} />
      <View style={styles.rowText}>
        <Text variant="labelMd" numberOfLines={1} style={styles.rowTitle}>
          {debt.personName}
        </Text>
        <Text
          variant="labelSm"
          numberOfLines={1}
          style={{ color: overdue ? colors.tertiary : colors.onSurfaceVariant }}
        >
          {parts.join(', ')}
        </Text>
      </View>
      <AmountText
        amount={fromCents(settled ? toCents(debt.amount) : remainingCents)}
        currency={debt.currency}
        locale={locale}
        size={15}
        weight="600"
        color={settled ? colors.onSurfaceVariant : colors.onSurface}
        dimColor={colors.onSurfaceVariant}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing['2xl'] },
  content: { paddingHorizontal: spacing.lg, paddingTop: 2, gap: spacing.lg },
  loading: { paddingVertical: spacing.stackLg, alignItems: 'center' },
  hero: { borderRadius: radii.xl, padding: 20, gap: 4 },
  heroGap: { marginTop: spacing.md },
  empty: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: radii.xl - 4,
  },
  centered: { textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    minHeight: 64,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15 },
  closed: { gap: spacing.md },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  footnote: { paddingHorizontal: 4 },
  pressed: { opacity: 0.7 },
});
