import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { NavRow } from '@/components/planning/NavRow';
import { RecurringRuleEditModal } from '@/components/recurring/RecurringRuleEditModal';
import { RecurringRuleItem, recurringRuleTitle } from '@/components/recurring/RecurringRuleItem';
import { AmountText } from '@/components/ui/AmountText';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, SectionTitle } from '@/components/ui/ListGroup';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useCategories } from '@/hooks/useCategories';
import { useRecurringRules } from '@/hooks/useRecurringRules';
import { fromISODate } from '@/lib/format';
import { nextOccurrenceDate } from '@/lib/recurring';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { isSubscription, type Currency, type RecurringFrequency, type RecurringRule } from '@/types';
import { useRouter } from '@/lib/navigation';

/** Sıklık → aylık eşdeğer çarpanı (özet kart için yaklaşık aylık tutar). */
const MONTHLY_FACTOR: Record<RecurringFrequency, number> = {
  daily: 365 / 12,
  weekly: 52 / 12,
  monthly: 1,
  yearly: 1 / 12,
};

/** Mürekkep zemin üstünde okunur gelir / gider tonları (maket). */
const ON_INK_INCOME = '#5BD68B';
const ON_INK_EXPENSE = '#FF8A7E';

/** "Yaklaşan" şeridinde gösterilecek en fazla kart. */
const UPCOMING_LIMIT = 8;
/** i18n metnindeki tutar yer tutucusu (vurgulu parça ayrı renkte çizilir). */
const AMOUNT_TOKEN = '\u0000';

/**
 * Tekrarlayan İşlemler yönetim ekranı (Part 6, normal route).
 * Özet (aylık otomatik gelir/gider) + yaklaşan tekrarlar + gelir/gider grupları.
 * Liste → tap → düzenle/sil modal'ı. Oluşturma Quick Add'deki "Tekrarla" toggle'ından yapılır.
 */
export default function RecurringRulesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const mainCurrency = useMainCurrency();

  const { data: allRules = [], isLoading } = useRecurringRules();
  const router = useRouter();
  // Abonelikler kendi ekranında (Ayarlar → Abonelikler) yönetilir; burada tekrar listelenmez,
  // toplamlara da girmez. Alttaki satır oraya götürür.
  const rules = useMemo(() => allRules.filter((r) => !isSubscription(r)), [allRules]);
  const subscriptionCount = allRules.length - rules.length;
  const { data: categories = [] } = useCategories();

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const [editing, setEditing] = useState<RecurringRule | null>(null);

  const incomeRules = useMemo(() => rules.filter((r) => r.kind === 'income'), [rules]);
  const expenseRules = useMemo(() => rules.filter((r) => r.kind === 'expense'), [rules]);

  // Özet: farklı para birimleri ASLA tek toplama karışmaz (bkz. lib/currencyScope). Raporlama
  // para birimi (yoksa profil varsayılanı) kullanılır; o birimde kural yoksa ilk aktif kuralınki.
  const overview = useMemo(() => {
    const active = rules.filter((r) => r.active);
    if (active.length === 0) return null;
    const preferred: Currency = mainCurrency;
    const currency = active.some((r) => r.currency === preferred) ? preferred : active[0].currency;
    let income = 0;
    let expense = 0;
    // Diğer para birimindeki kurallar toplama girmez; bu durumda kapsam hero'da yazılır.
    const hasOtherCurrencies = active.some((r) => r.currency !== currency);
    for (const r of active) {
      if (r.currency !== currency) continue;
      const monthly = r.amount * MONTHLY_FACTOR[r.frequency];
      if (r.kind === 'income') income += monthly;
      else expense += monthly;
    }
    return { currency, income, expense, remaining: income - expense, hasOtherCurrencies };
  }, [rules, mainCurrency]);

  const upcoming = useMemo(() => {
    const items: { rule: RecurringRule; date: string }[] = [];
    for (const r of rules) {
      if (!r.active) continue;
      const date = nextOccurrenceDate(r);
      if (date) items.push({ rule: r, date });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, UPCOMING_LIMIT);
  }, [rules]);

  const intl = locale === 'tr' ? 'tr-TR' : 'en-US';
  const monthFmt = useMemo(() => new Intl.DateTimeFormat(intl, { month: 'short' }), [intl]);
  const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(intl, { weekday: 'short' }), [intl]);

  const renderRemaining = () => {
    if (!overview) return null;
    const positive = overview.remaining >= 0;
    const text = positive
      ? t('recurring.overview.remaining', {
          amount: AMOUNT_TOKEN,
          defaultValue: 'Sabit ödemelerden sonra ayda {{amount}} kalıyor',
        })
      : t('recurring.overview.deficit', {
          amount: AMOUNT_TOKEN,
          defaultValue: 'Sabit ödemeler gelirini ayda {{amount}} aşıyor',
        });
    const [before, after = ''] = text.split(AMOUNT_TOKEN);
    return (
      <Text variant="bodyMd" style={[styles.remaining, { color: colors.onHero }]}>
        {before}
        <AmountText
          amount={Math.abs(overview.remaining)}
          currency={overview.currency}
          locale={locale}
          size={14}
          color={positive ? colors.accent : ON_INK_EXPENSE}
          dimColor={positive ? colors.accent : ON_INK_EXPENSE}
        />
        {after}
      </Text>
    );
  };

  const total = overview ? overview.income + overview.expense : 0;

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title={t('recurring.listTitle')}
          subtitle={t('recurring.subtitle', {
            defaultValue: 'Otomatik eklenen gelir ve giderlerin',
          })}
        />

        <View style={styles.content}>
          {isLoading ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : rules.length > 0 ? (
            <>
              {overview ? (
                <View style={[styles.hero, { backgroundColor: colors.hero }]}>
                  <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
                    {`${t('recurring.overview.title', {
                      defaultValue: 'Her ay otomatik',
                    })} · ${overview.currency}`}
                  </Text>
                  <View style={styles.heroRow}>
                    <View style={styles.heroStat}>
                      <View style={styles.heroLabel}>
                        <Icon name="arrow-down" size={15} color={ON_INK_INCOME} strokeWidth={1.9} />
                        <Text variant="bodyMd" style={[styles.small, { color: colors.onHeroVariant }]}>
                          {t('transactions.filters.income')}
                        </Text>
                      </View>
                      <AmountText
                        amount={overview.income}
                        currency={overview.currency}
                        locale={locale}
                        size={22}
                        color={colors.onHero}
                        dimColor={colors.onHeroVariant}
                      />
                    </View>
                    <View style={styles.heroStat}>
                      <View style={styles.heroLabel}>
                        <Icon name="arrow-up" size={15} color={ON_INK_EXPENSE} strokeWidth={1.9} />
                        <Text variant="bodyMd" style={[styles.small, { color: colors.onHeroVariant }]}>
                          {t('transactions.filters.expense')}
                        </Text>
                      </View>
                      <AmountText
                        amount={overview.expense}
                        currency={overview.currency}
                        locale={locale}
                        size={22}
                        color={colors.onHero}
                        dimColor={colors.onHeroVariant}
                      />
                    </View>
                  </View>
                  {total > 0 ? (
                    <View style={styles.ratio}>
                      {overview.income > 0 ? (
                        <View
                          style={{
                            flex: overview.income,
                            backgroundColor: colors.accent,
                          }}
                        />
                      ) : null}
                      {overview.expense > 0 ? (
                        <View
                          style={{
                            flex: overview.expense,
                            backgroundColor: ON_INK_EXPENSE,
                          }}
                        />
                      ) : null}
                    </View>
                  ) : null}
                  {renderRemaining()}
                  {overview.hasOtherCurrencies ? (
                    <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                      {t('recurring.overview.onlyCurrency', { currency: overview.currency })}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {upcoming.length > 0 ? (
                <View style={styles.section}>
                  <SectionTitle
                    title={t('recurring.upcoming', {
                      defaultValue: 'Yaklaşan',
                    })}
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.upcomingScroll}
                    contentContainerStyle={styles.upcomingRow}
                  >
                    {upcoming.map(({ rule, date }, i) => {
                      const first = i === 0;
                      const d = fromISODate(date);
                      const income = rule.kind === 'income';
                      const fg = first ? colors.onHero : colors.onSurface;
                      const muted = first ? colors.onHeroVariant : colors.onSurfaceVariant;
                      // Diğer kartlarla aynı anlam: gider nötr, gelir gelir rengi (ilk kart mürekkep zeminde).
                      const amountColor = income
                        ? first
                          ? ON_INK_INCOME
                          : colors.secondary
                        : fg;
                      return (
                        <Pressable
                          key={rule.id}
                          accessibilityRole="button"
                          onPress={() => setEditing(rule)}
                          style={({ pressed }) => [
                            styles.dateCard,
                            {
                              backgroundColor: first ? colors.hero : colors.surfaceContainerLowest,
                            },
                            pressed && { opacity: 0.8 },
                          ]}
                        >
                          <View style={styles.dateTop}>
                            <Text style={[styles.dayNum, { color: fg }]} maxFontSizeMultiplier={1.2}>
                              {d.getDate()}
                            </Text>
                            <Text
                              variant="bodyMd"
                              numberOfLines={1}
                              style={[styles.small, styles.dateMeta, { color: muted }]}
                            >
                              {`${monthFmt.format(d)}, ${weekdayFmt.format(d)}`}
                            </Text>
                          </View>
                          <View style={styles.dateBottom}>
                            <Text variant="labelMd" numberOfLines={1} style={{ color: fg }}>
                              {recurringRuleTitle(rule, categoryById.get(rule.categoryId), t)}
                            </Text>
                            <AmountText
                              amount={income ? rule.amount : -rule.amount}
                              currency={rule.currency}
                              locale={locale}
                              size={14}
                              signed
                              color={amountColor}
                              dimColor={first ? muted : undefined}
                            />
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {incomeRules.length > 0 ? (
                <View style={styles.group}>
                  <Text variant="labelMd" color="onSurfaceVariant" style={styles.groupTitle}>
                    {t('recurring.groupIncome', { defaultValue: 'Gelirler' })}
                  </Text>
                  <ListGroup inset={70}>
                    {incomeRules.map((rule) => (
                      <RecurringRuleItem
                        key={rule.id}
                        rule={rule}
                        category={categoryById.get(rule.categoryId)}
                        locale={locale}
                        onPress={() => setEditing(rule)}
                      />
                    ))}
                  </ListGroup>
                </View>
              ) : null}

              {expenseRules.length > 0 ? (
                <View style={styles.group}>
                  <Text variant="labelMd" color="onSurfaceVariant" style={styles.groupTitle}>
                    {t('recurring.groupExpense', { defaultValue: 'Giderler' })}
                  </Text>
                  <ListGroup inset={70}>
                    {expenseRules.map((rule) => (
                      <RecurringRuleItem
                        key={rule.id}
                        rule={rule}
                        category={categoryById.get(rule.categoryId)}
                        locale={locale}
                        onPress={() => setEditing(rule)}
                      />
                    ))}
                  </ListGroup>
                </View>
              ) : null}

              <Text variant="bodyMd" color="onSurfaceVariant" style={styles.hint}>
                {t('recurring.listHint', {
                  defaultValue:
                    "Bir kurala dokunarak tutarı, kategoriyi veya sıklığı değiştirebilirsin. Yeni kural için hızlı eklemede Tekrarla'yı aç.",
                })}
              </Text>
            </>
          ) : (
            <EmptyState icon="repeat" body={t('recurring.listEmpty')} />
          )}

          {subscriptionCount > 0 ? (
            <ListGroup>
              <NavRow
                icon="credit-card"
                tone="neutral"
                label={t('recurring.subscriptionsLink', { count: subscriptionCount })}
                onPress={() => router.push('/subscriptions')}
              />
            </ListGroup>
          ) : null}
        </View>
      </ScrollView>

      {editing ? (
        <RecurringRuleEditModal
          rule={editing}
          categories={categories}
          locale={locale}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.stackLg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: 22,
  },
  hero: {
    borderRadius: radii.xl,
    padding: spacing.lg + 4,
    gap: 14,
  },
  heroRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroStat: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  heroLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
  },
  ratio: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 3,
  },
  remaining: {
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    gap: spacing.md,
  },
  upcomingScroll: {
    marginHorizontal: -spacing.lg,
  },
  upcomingRow: {
    gap: 10,
    paddingHorizontal: spacing.lg,
  },
  dateCard: {
    width: 136,
    padding: 14,
    borderRadius: 20,
    gap: 14,
  },
  dateTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  dayNum: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  dateMeta: {
    flexShrink: 1,
  },
  dateBottom: {
    gap: 2,
  },
  group: {
    gap: 10,
  },
  groupTitle: {
    paddingHorizontal: spacing.xs,
  },
  hint: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: spacing.xs,
  },
  loading: {
    paddingVertical: spacing.stackLg,
    alignItems: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: spacing.lg + 4,
    borderRadius: radii.xl - 4,
  },
  emptyText: {
    textAlign: 'center',
    lineHeight: 22,
  },
});
