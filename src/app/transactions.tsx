import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { accountName } from '@/components/accounts/accountMeta';
import { AdBannerInline } from '@/components/ads/AdBanner';
import { DAY_CARD_RADIUS, DayHeader, RowDivider } from '@/components/dashboard/TransactionDayGroup';
import { TransactionItem } from '@/components/dashboard/TransactionItem';
import { TransactionsSummaryCard } from '@/components/dashboard/TransactionsSummaryCard';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { useAccounts } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useTransactions } from '@/hooks/useTransactions';
import { filterTransactionsByAccount, sortAccounts } from '@/lib/accounts';
import { categoryLabel } from '@/lib/categories';
import { distinctCurrencies } from '@/lib/currencyScope';
import { formatMonthYear, toISODate } from '@/lib/format';
import { useAppStore } from '@/stores/useAppStore';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { CategoryKind, Currency, Transaction } from '@/types';
import { useRouter } from '@/lib/navigation';
import { SwipeableTransactionRow } from '@/components/dashboard/SwipeableTransactionRow';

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

  // Öneri kartı gibi bir yerden kategoriye süzülmüş açılabilir (?category=<id>).
  const params = useLocalSearchParams<{ category?: string }>();
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(params.category ?? null);
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>('all');
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const mainCurrency = useMainCurrency();
  // Tür satırda (3 seçenek, panel yok); tarih/kategori/hesap/para birimi tek filtre panelinde.
  const [filtersOpen, setFiltersOpen] = useState(false);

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
    let prevMonth = '';
    return Array.from(groups.entries()).map(([key, data], index) => {
      const month = key.slice(0, 7); // 'YYYY-MM'
      const newMonth = month !== prevMonth;
      prevMonth = month;
      return {
        key,
        first: index === 0,
        monthTitle: newMonth ? formatMonthYear(month, locale) : undefined,
        data,
      };
    });
  }, [filtered, locale]);

  const kindOptions = [
    { value: 'all', label: t('transactions.filters.all') },
    { value: 'income', label: t('transactions.filters.income') },
    { value: 'expense', label: t('transactions.filters.expense') },
  ];

  // Kategori seçenekleri seçili türe göre daralır (gelir seçiliyken gider kategorisi yok).
  const categoryOptions = [
    { value: ALL_CATEGORIES, label: t('transactions.filters.allCategories') },
    ...categories
      .filter((c) => kindFilter === 'all' || c.kind === kindFilter)
      .map((c) => ({ value: c.id, label: categoryLabel(c, t) })),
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
  // Filtre düğmesi etkin seçimleri kendi etiketinde söyler (rozet/sayaç yok).
  const activeLabels = [
    dateRange !== 'all' ? dateOptions.find((o) => o.value === dateRange)?.label : null,
    categoryFilter ? categoryOptions.find((o) => o.value === categoryFilter)?.label : null,
    filterAccount ? accountName(filterAccount, t) : null,
    currencyFilter !== 'all' ? currencyFilter : null,
  ].filter((l): l is string => !!l);
  const filterLabel = activeLabels.length > 0 ? activeLabels.join(', ') : t('transactions.filters.more');

  const clearExtraFilters = () => {
    setCategoryFilter(null);
    setDateRange('all');
    setCurrencyFilter('all');
    setAccountFilter(null);
  };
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
        <View style={styles.kind}>
          <SegmentedControl
            tone="filter"
            options={kindOptions}
            value={kindFilter}
            onChange={(v) => {
              setKindFilter(v as KindFilter);
              // Seçili kategori yeni türe ait değilse filtre boşa düşmesin.
              const cat = categoryFilter ? categoryById.get(categoryFilter) : null;
              if (cat && v !== 'all' && cat.kind !== v) setCategoryFilter(null);
            }}
          />
        </View>
        <Chip
          kind="filter"
          icon="sliders-horizontal"
          trailingIcon="chevron-down"
          style={styles.filterChip}
          label={filterLabel}
          selected={activeLabels.length > 0}
          accessibilityLabel={`${t('transactions.filters.more')}: ${activeLabels.join(', ') || t('transactions.filters.none')}`}
          onPress={() => setFiltersOpen(true)}
        />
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
                  <SectionTitle title={section.monthTitle} />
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
              <SwipeableTransactionRow
                transaction={item}
                onEdit={() => router.push({ pathname: '/transaction-edit', params: { id: item.id } })}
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
              </SwipeableTransactionRow>
            </View>
          )}
          ItemSeparatorComponent={RowDivider}
        />
      ) : (
        <View style={styles.empty}>
          {/* Ortak boş durum: kısa ifade + tek eylem (filtreleri temizle). */}
          <EmptyState
            icon="file-text"
            body={t('transactions.empty')}
            action={{ label: t('transactions.clearFilters'), onPress: clearFilters }}
          />
        </View>
      )}

      <AdBannerInline />

      <BottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('transactions.filters.more')}
        footer={
          activeLabels.length > 0 ? (
            <Button label={t('transactions.clearFilters')} variant="ghost" onPress={clearExtraFilters} />
          ) : undefined
        }
      >
        {/* Çok sayıda kategori/hesapta panel ekrana sığmaz: gruplar kendi içinde kayar, başlık ve
            temizle düğmesi her zaman görünür kalır. */}
        <ScrollView style={styles.filterScroll} showsVerticalScrollIndicator={false} bounces={false}>
          <FilterGroup
            title={t('transactions.filters.dateRange')}
            options={dateOptions}
            value={dateRange}
            onChange={(v) => setDateRange(v as DateRange)}
          />
          {showAccountFilter ? (
            <FilterGroup
              title={t('transactions.filters.account')}
              options={accountOptions}
              value={accountFilter ?? ALL_ACCOUNTS}
              onChange={(v) => setAccountFilter(v === ALL_ACCOUNTS ? null : v)}
            />
          ) : null}
          {showCurrencyFilter ? (
            <FilterGroup
              title={t('transactions.filters.currency')}
              options={currencyOptions}
              value={currencyFilter}
              onChange={(v) => setCurrencyFilter(v as CurrencyFilter)}
            />
          ) : null}
          <FilterGroup
            title={t('transactions.filters.category')}
            options={categoryOptions}
            value={categoryFilter ?? ALL_CATEGORIES}
            onChange={(v) => setCategoryFilter(v === ALL_CATEGORIES ? null : v)}
          />
        </ScrollView>
      </BottomSheet>
    </Screen>
  );
}

/** Filtre panelindeki bir grup: başlık + sarılan seçim hapları (tek seçim). */
function FilterGroup({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.group}>
      <Text variant="labelMd" color="onSurfaceVariant" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.groupChips} accessibilityRole="radiogroup">
        {options.map((o) => (
          <Chip
            key={o.value}
            role="radio"
            label={o.label}
            selected={o.value === value}
            onPress={() => onChange(o.value)}
            style={styles.groupChip}
          />
        ))}
      </View>
    </View>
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
    gap: 12,
  },
  kind: { flexGrow: 0 },
  // Filtre düğmesi (ortak Chip, kind="filter"): etkin seçimler etiketin kendisinde yazar.
  filterChip: { alignSelf: 'flex-start', maxWidth: '100%' },
  filterScroll: { flexGrow: 0 },
  group: { gap: 10, marginBottom: 20 },
  // Uzun hesap/kategori adı satırı taşırmaz; Chip etiketi tek satırda kısalır.
  groupChip: { maxWidth: '100%' },
  groupChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
