import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { accountName } from '@/components/accounts/accountMeta';
import { AdBannerInline } from '@/components/ads/AdBanner';
import { DAY_CARD_RADIUS, DayHeader, RowDivider } from '@/components/dashboard/TransactionDayGroup';
import { TransactionItem } from '@/components/dashboard/TransactionItem';
import { TransactionsSummaryCard } from '@/components/dashboard/TransactionsSummaryCard';
import { PreferencePicker } from '@/components/settings/PreferencePicker';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useAccounts } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useTransactions } from '@/hooks/useTransactions';
import { filterTransactionsByAccount, sortAccounts } from '@/lib/accounts';
import { categoryLabel } from '@/lib/categories';
import { distinctCurrencies } from '@/lib/currencyScope';
import { formatMonthYear, toISODate } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { CategoryKind, Currency, Transaction } from '@/types';
import { useRouter } from '@/lib/navigation';

type KindFilter = 'all' | CategoryKind;
type DateRange = 'all' | 'thisMonth' | 'thisYear' | 'last30days';
type CurrencyFilter = 'all' | Currency;

/** Filtrenin başlangıç değeri yokken kategori seçici için "hepsi" sentinel'i. */
const ALL_CATEGORIES = 'all';
/** Hesap filtresi için "hepsi" sentinel'i. */
const ALL_ACCOUNTS = 'all';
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
  // last30days: bugün dahil 30 gün → 29 gün geri (30 çıkarmak 31 gün kapsıyordu).
  const d = new Date(now);
  d.setDate(d.getDate() - 29);
  return toISODate(d);
}

/**
 * Tüm İşlemler (Part 13): dashboard "Tümü" hedefi. Tür / kategori / tarih filtreleri +
 * gün bazlı gruplama (ana sayfadaki gün kartlarıyla aynı tasarım; ay değişince ay başlığı).
 * Satıra tap → transaction-edit modal (düzenle/sil).
 */
export default function TransactionsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);

  const { data: transactions = [], isLoading } = useTransactions();
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();

  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('all');
  const [kindPickerOpen, setKindPickerOpen] = useState(false);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const mainCurrency = useMainCurrency();
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Para birimi filtresi YALNIZCA birden fazla para birimi varsa gösterilir (dashboard'daki
  // seçiciyle aynı koşul). Tek para birimi kullananın filtre şeridi eskisi gibi kalır.
  const currencies = useMemo(() => distinctCurrencies(transactions), [transactions]);
  const showCurrencyFilter = currencies.length >= 2;
  // Hesap filtresi yalnızca birden fazla hesap varsa (arşivlenenler dahil; geçmiş aranabilsin).
  const sortedAccounts = useMemo(() => sortAccounts(accounts), [accounts]);
  const showAccountFilter = sortedAccounts.length >= 2;
  const filterAccount = sortedAccounts.find((a) => a.id === accountFilter) ?? null;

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
    if (filterAccount) {
      result = filterTransactionsByAccount(result, filterAccount);
    }
    return [...result].sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, kindFilter, categoryFilter, dateRange, currencyFilter, filterAccount]);

  // filtered date desc sıralı → gün anahtarları da desc gelir, gün içi sıra korunur.
  // Her gün bir SectionList bölümü (sanallaştırma korunur); ayın ilk görünen gününe ay başlığı.
  const sections = useMemo(() => {
    const groups = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const arr = groups.get(tx.date);
      if (arr) {
        arr.push(tx);
      } else {
        groups.set(tx.date, [tx]);
      }
    }
    const monthCounts = new Map<string, number>();
    for (const tx of filtered) {
      const m = tx.date.slice(0, 7);
      monthCounts.set(m, (monthCounts.get(m) ?? 0) + 1);
    }
    let prevMonth = '';
    return Array.from(groups.entries()).map(([key, data], index) => {
      const month = key.slice(0, 7); // 'YYYY-MM'
      const newMonth = month !== prevMonth;
      prevMonth = month;
      return {
        key,
        first: index === 0,
        monthTitle: newMonth ? formatMonthYear(month, locale) : undefined,
        monthCount: newMonth ? monthCounts.get(month) ?? 0 : 0,
        data,
      };
    });
  }, [filtered, locale]);

  const kindOptions = [
    { value: 'all', label: t('transactions.filters.allKinds') },
    { value: 'income', label: t('transactions.filters.income') },
    { value: 'expense', label: t('transactions.filters.expense') },
  ];

  const categoryOptions = [
    { value: ALL_CATEGORIES, label: t('transactions.filters.allCategories') },
    ...categories.map((c) => ({ value: c.id, label: categoryLabel(c, t) })),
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

  const accountOptions = [
    { value: ALL_ACCOUNTS, label: t('transactions.filters.allAccounts') },
    ...sortedAccounts.map((a) => ({ value: a.id, label: a.isDefault ? accountName(a, t) : `${accountName(a, t)}, ${a.currency}` })),
  ];
  const accountChipLabel = filterAccount
    ? accountName(filterAccount, t)
    : t('transactions.filters.account');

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
    setAccountFilter(null);
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('transactions.title')}
        subtitle={t('transactions.count', { count: filtered.length })}
      />

      <View style={styles.filters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.chipScroll}
        >
          {/* Tür de diğer filtreler gibi bir hap: ayrı segment seçici aynı satırı ikinci kez kuruyordu. */}
          <FilterChip
            label={kindOptions.find((o) => o.value === kindFilter)?.label ?? t('transactions.filters.all')}
            active={kindFilter !== 'all'}
            onPress={() => setKindPickerOpen(true)}
          />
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
          {showAccountFilter ? (
            <FilterChip
              label={accountChipLabel}
              active={filterAccount !== null}
              onPress={() => setAccountPickerOpen(true)}
            />
          ) : null}
          {showCurrencyFilter ? (
            <FilterChip
              label={currencyChipLabel}
              active={currencyFilter !== 'all'}
              onPress={() => setCurrencyPickerOpen(true)}
            />
          ) : null}
        </ScrollView>
      </View>

      {/* Yüklenirken "filtrelerle eşleşen işlem yok" gösterilmez (diğer ekranlarla aynı desen). */}
      {isLoading && transactions.length === 0 ? (
        <View style={styles.loading}>
          <Spinner />
        </View>
      ) : filtered.length > 0 ? (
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
          ListHeaderComponent={
            <View style={styles.summary}>
              <TransactionsSummaryCard
                items={filtered}
                main={mainCurrency}
                preferred={currencyFilter !== 'all' ? currencyFilter : filterAccount?.currency ?? null}
                locale={locale}
              />
            </View>
          }
          renderSectionHeader={({ section }) => (
            <View
              style={section.first ? styles.firstGap : section.monthTitle ? styles.monthGap : styles.dayGap}
            >
              {section.monthTitle ? (
                <View style={styles.monthTitle}>
                  <SectionTitle title={section.monthTitle} meta={String(section.monthCount)} />
                </View>
              ) : null}
              <View style={[styles.dayTop, { backgroundColor: colors.surfaceContainerLowest }]}>
                <DayHeader date={section.key} items={section.data} locale={locale} />
              </View>
            </View>
          )}
          renderItem={({ item, index, section }) => (
            <View
              style={[
                styles.rowWrap,
                { backgroundColor: colors.surfaceContainerLowest },
                index === section.data.length - 1 && styles.rowLast,
              ]}
            >
              <TransactionItem
                transaction={item}
                category={categoryById.get(item.categoryId)}
                locale={locale}
                onPress={() =>
                  router.push({
                    pathname: '/transaction-edit',
                    params: { id: item.id },
                  })
                }
              />
            </View>
          )}
          ItemSeparatorComponent={RowDivider}
        />
      ) : (
        <View style={styles.empty}>
          {/* Maket "Boş durum": beyaz kart, 56'lık yuvarlak karo, kısa metin. */}
          <EmptyState
            icon="file-text"
            body={t('transactions.empty')}
            action={{ label: t('transactions.clearFilters'), onPress: clearFilters }}
          />
        </View>
      )}

      <AdBannerInline />

      <PreferencePicker
        visible={kindPickerOpen}
        title={t('transactions.filters.type')}
        options={kindOptions}
        selectedValue={kindFilter}
        onSelect={(v) => setKindFilter(v as KindFilter)}
        onClose={() => setKindPickerOpen(false)}
      />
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
      <PreferencePicker
        visible={accountPickerOpen}
        title={t('transactions.filters.account')}
        options={accountOptions}
        selectedValue={accountFilter ?? ALL_ACCOUNTS}
        onSelect={(v) => setAccountFilter(v === ALL_ACCOUNTS ? null : v)}
        onClose={() => setAccountPickerOpen(false)}
      />
    </Screen>
  );
}

/**
 * Filtre hapı: pasifken beyaz + ince kenar, aktifken lime dolgu (hangi filtrenin açık olduğu bir
 * bakışta görünür). Seçim etiketin kendisinde yazar ("Tüm kategoriler" → "Market").
 */
function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const fg = active ? colors.onAccent : colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active
          ? { backgroundColor: colors.accent, borderColor: colors.accent }
          : { backgroundColor: colors.surfaceContainerLowest, borderColor: colors.outlineVariant },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text variant="labelMd" numberOfLines={1} style={[styles.chipLabel, { color: fg }]}>
        {label}
      </Text>
      <Icon name="chevron-down" size={14} color={fg} strokeWidth={1.9} />
    </Pressable>
  );
}

/** Maket: liste ve filtreler 16'lık sayfa kenar boşluğunda (başlık 20'de kalır). */
const PAGE_X = 16;

const styles = StyleSheet.create({
  summary: {
    paddingTop: 14,
    paddingBottom: 4,
  },
  filters: {
    paddingHorizontal: PAGE_X,
    paddingTop: 2,
    gap: 18,
  },
  chipScroll: {
    marginHorizontal: -PAGE_X,
    flexGrow: 0,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: PAGE_X,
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
    paddingHorizontal: PAGE_X,
    paddingBottom: spacing.xl,
  },
  firstGap: {
    paddingTop: 14,
  },
  monthGap: {
    paddingTop: 26,
  },
  dayGap: {
    paddingTop: 10,
  },
  monthTitle: {
    paddingTop: 4,
    paddingBottom: spacing.md,
  },
  dayTop: {
    borderTopLeftRadius: DAY_CARD_RADIUS,
    borderTopRightRadius: DAY_CARD_RADIUS,
  },
  rowWrap: {
    overflow: 'hidden',
  },
  rowLast: {
    borderBottomLeftRadius: DAY_CARD_RADIUS,
    borderBottomRightRadius: DAY_CARD_RADIUS,
    paddingBottom: 4,
  },
  empty: {
    flex: 1,
    paddingHorizontal: PAGE_X,
    paddingTop: 18,
  },
  loading: {
    flex: 1,
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
  },
  clearButton: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    minHeight: 44,
  },
});
