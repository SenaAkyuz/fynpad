import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { AdBannerInline } from '@/components/ads/AdBanner';
import { PreferencePicker } from '@/components/settings/PreferencePicker';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { useCategories } from '@/hooks/useCategories';
import { useTransactions } from '@/hooks/useTransactions';
import { distinctCurrencies } from '@/lib/currencyScope';
import { formatMonthYear, formatTransactionDate, toISODate } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, CategoryKind, Currency, Locale, Transaction } from '@/types';

type KindFilter = 'all' | CategoryKind;
type DateRange = 'all' | 'thisMonth' | 'thisYear' | 'last30days';
type CurrencyFilter = 'all' | Currency;

/** Filtrenin başlangıç değeri yokken kategori seçici için "hepsi" sentinel'i. */
const ALL_CATEGORIES = 'all';
/** Para birimi filtresi için "hepsi" sentinel'i. Liste toplama yapmadığı için "Tümü" güvenli. */
const ALL_CURRENCIES = 'all';

/** dateRange → ISO 'YYYY-MM-DD' alt sınır (transaction.date >= cutoff). */
function computeCutoff(range: Exclude<DateRange, 'all'>): string {
  const now = new Date();
  if (range === 'thisMonth') {
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  }
  if (range === 'thisYear') {
    return `${now.getFullYear()}-01-01`;
  }
  // last30days
  const d = new Date(now);
  d.setDate(d.getDate() - 30);
  return toISODate(d);
}

/**
 * Tüm İşlemler (Part 13): dashboard "Tümünü Gör" hedefi. Tür / kategori / tarih
 * filtreleri + ay bazlı gruplama. Satıra tap → transaction-edit modal (düzenle/sil).
 */
export default function TransactionsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);

  const { data: transactions = [] } = useTransactions();
  const { data: categories = [] } = useCategories();

  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('all');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Para birimi filtresi YALNIZCA birden fazla para birimi varsa gösterilir (dashboard'daki
  // seçiciyle aynı koşul). Tek para birimi kullananın filtre şeridi eskisi gibi kalır.
  const currencies = useMemo(() => distinctCurrencies(transactions), [transactions]);
  const showCurrencyFilter = currencies.length >= 2;

  const filtered = useMemo(() => {
    let result = transactions;
    if (kindFilter !== 'all') {
      result = result.filter((tx) => tx.kind === kindFilter);
    }
    if (categoryFilter) {
      result = result.filter((tx) => tx.categoryId === categoryFilter);
    }
    if (dateRange !== 'all') {
      const cutoff = computeCutoff(dateRange);
      result = result.filter((tx) => tx.date >= cutoff);
    }
    if (currencyFilter !== 'all') {
      result = result.filter((tx) => tx.currency === currencyFilter);
    }
    return [...result].sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, kindFilter, categoryFilter, dateRange, currencyFilter]);

  // filtered date desc sıralı → ay anahtarları da desc gelir, ay içi de desc kalır.
  const sections = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const key = tx.date.slice(0, 7); // 'YYYY-MM'
      const arr = groups.get(key);
      if (arr) {
        arr.push(tx);
      } else {
        groups.set(key, [tx]);
      }
    }
    return Array.from(groups.entries()).map(([key, data]) => ({
      key,
      title: formatMonthYear(key, locale),
      data,
    }));
  }, [filtered, locale]);

  const kindOptions = [
    { value: 'all', label: t('transactions.filters.all') },
    { value: 'income', label: t('transactions.filters.income') },
    { value: 'expense', label: t('transactions.filters.expense') },
  ];

  const categoryOptions = [
    { value: ALL_CATEGORIES, label: t('transactions.filters.allCategories') },
    ...categories.map((c) => ({ value: c.id, label: t(c.name) })),
  ];

  const dateOptions: { value: DateRange; label: string }[] = [
    { value: 'all', label: t('transactions.filters.allDates') },
    { value: 'thisMonth', label: t('transactions.filters.thisMonth') },
    { value: 'thisYear', label: t('transactions.filters.thisYear') },
    { value: 'last30days', label: t('transactions.filters.last30days') },
  ];

  const currencyOptions = [
    { value: ALL_CURRENCIES, label: t('transactions.filters.allCurrencies') },
    ...currencies.map((c) => ({ value: c, label: c })),
  ];

  const categoryChipLabel = categoryFilter
    ? t(categoryById.get(categoryFilter)?.name ?? 'transactions.filters.category')
    : t('transactions.filters.allCategories');
  const dateChipLabel =
    dateOptions.find((o) => o.value === dateRange)?.label ?? t('transactions.filters.allDates');
  const currencyChipLabel = currencyFilter === 'all' ? t('transactions.filters.currency') : currencyFilter;

  const clearFilters = () => {
    setKindFilter('all');
    setCategoryFilter(null);
    setDateRange('all');
    setCurrencyFilter('all');
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('transactions.title')}
        subtitle={t('transactions.count', { count: filtered.length })}
      />

      <View style={styles.filters}>
        <SegmentedControl
          options={kindOptions}
          value={kindFilter}
          onChange={(v) => setKindFilter(v as KindFilter)}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.chipScroll}
        >
          <FilterChip
            label={categoryChipLabel}
            active={categoryFilter !== null}
            onPress={() => setCategoryPickerOpen(true)}
          />
          <FilterChip
            label={dateChipLabel}
            active={dateRange !== 'all'}
            onPress={() => setDatePickerOpen(true)}
          />
          {showCurrencyFilter ? (
            <FilterChip
              label={currencyChipLabel}
              active={currencyFilter !== 'all'}
              onPress={() => setCurrencyPickerOpen(true)}
            />
          ) : null}
        </ScrollView>
      </View>

      {filtered.length > 0 ? (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          // Sanallaştırma pencereleri: liste büyüdükçe (yüzlerce işlem) yalnızca görünür alan +
          // küçük bir tampon render edilir → bellek ve ilk render sabit kalır, akıcılık korunur.
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={9}
          renderSectionHeader={({ section }) => (
            <Text variant="labelMd" color="onSurfaceVariant" style={styles.sectionHeader}>
              {section.title}
            </Text>
          )}
          renderItem={({ item, index, section }) => (
            <TransactionRow
              transaction={item}
              category={categoryById.get(item.categoryId)}
              locale={locale}
              first={index === 0}
              last={index === section.data.length - 1}
              onPress={() =>
                router.push({
                  pathname: '/transaction-edit',
                  params: { id: item.id },
                })
              }
            />
          )}
          ItemSeparatorComponent={RowSeparator}
        />
      ) : (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceContainer }]}>
            <Icon name="file-text" size={24} color={colors.onSurface} />
          </View>
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.emptyText}>
            {t('transactions.empty')}
          </Text>
          <Button
            label={t('transactions.clearFilters')}
            variant="secondary"
            onPress={clearFilters}
            style={styles.clearButton}
          />
        </View>
      )}

      <AdBannerInline />

      <PreferencePicker
        visible={categoryPickerOpen}
        title={t('transactions.filters.category')}
        options={categoryOptions}
        selectedValue={categoryFilter ?? ALL_CATEGORIES}
        onSelect={(v) => setCategoryFilter(v === ALL_CATEGORIES ? null : v)}
        onClose={() => setCategoryPickerOpen(false)}
      />
      <PreferencePicker
        visible={datePickerOpen}
        title={t('transactions.filters.dateRange')}
        options={dateOptions}
        selectedValue={dateRange}
        onSelect={(v) => setDateRange(v)}
        onClose={() => setDatePickerOpen(false)}
      />
      <PreferencePicker
        visible={currencyPickerOpen}
        title={t('transactions.filters.currency')}
        options={currencyOptions}
        selectedValue={currencyFilter}
        onSelect={(v) => setCurrencyFilter(v as CurrencyFilter)}
        onClose={() => setCurrencyPickerOpen(false)}
      />
    </Screen>
  );
}

/** Filtre hapı: beyaz + ince kenar; aktifken mürekkep dolgu. Sağda aşağı ok (seçici açar). */
function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const fg = active ? colors.onPrimary : colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : {
              backgroundColor: colors.surfaceContainerLowest,
              borderColor: colors.outlineVariant,
            },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text variant="labelMd" numberOfLines={1} style={[styles.chipLabel, { color: fg }]}>
        {label}
      </Text>
      <Icon name="chevron-down" size={16} color={fg} strokeWidth={2} />
    </Pressable>
  );
}

function RowSeparator() {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.surfaceContainerLowest }}>
      <View style={[styles.separator, { backgroundColor: colors.outlineVariant }]} />
    </View>
  );
}

type TransactionRowProps = {
  transaction: Transaction;
  category?: Category;
  locale: Locale;
  first: boolean;
  last: boolean;
  onPress: () => void;
};

/**
 * Liste satırı: yuvarlak nötr ikon + başlık (not / kategori) + "Kategori, tarih" + tutar.
 * Bölümün ilk/son satırı köşeleri yuvarlar → her ay beyaz bir grup gibi görünür (sanallaştırma korunur).
 */
const TransactionRow = memo(function TransactionRow({
  transaction,
  category,
  locale,
  first,
  last,
  onPress,
}: TransactionRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const income = transaction.kind === 'income';
  const categoryName = category ? t(category.name) : '';
  const title = transaction.note ?? categoryName;
  const date = formatTransactionDate(transaction.date, locale);
  const subtitle = categoryName ? `${categoryName}, ${date}` : date;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surfaceContainerLowest },
        first && styles.rowFirst,
        last && styles.rowLast,
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name={(category?.icon as IconName) ?? 'more-horizontal'} size={20} color={colors.onSurface} />
      </View>
      <View style={styles.rowTexts}>
        <View style={styles.rowTitleLine}>
          <Text variant="labelMd" numberOfLines={1} style={styles.rowTitle}>
            {title}
          </Text>
          {transaction.recurringRuleId ? (
            <Icon name="repeat" size={14} color={colors.onSurfaceVariant} strokeWidth={2} />
          ) : null}
        </View>
        <Text variant="bodyMd" color="onSurfaceVariant" numberOfLines={1} style={styles.rowSubtitle}>
          {subtitle}
        </Text>
      </View>
      <AmountText
        amount={income ? transaction.amount : -transaction.amount}
        currency={transaction.currency}
        locale={locale}
        size={15}
        signed
        color={income ? colors.secondary : colors.onSurface}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  filters: {
    paddingHorizontal: spacing.containerMargin - 4,
    paddingBottom: spacing.sm,
    gap: spacing.lg,
  },
  chipScroll: {
    marginHorizontal: -(spacing.containerMargin - 4),
    flexGrow: 0,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.containerMargin - 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    borderWidth: 1,
    gap: 6,
    maxWidth: 220,
  },
  chipLabel: {
    flexShrink: 1,
  },
  listContent: {
    paddingHorizontal: spacing.containerMargin - 4,
    paddingBottom: spacing.xl,
  },
  sectionHeader: {
    paddingTop: spacing.lg + 2,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowFirst: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  rowLast: {
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  rowSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 70,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    textAlign: 'center',
    lineHeight: 22,
  },
  clearButton: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
});
