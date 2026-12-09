import { PlatformDatePicker } from '@/components/ui/PlatformDatePicker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Text } from '@/components/ui/Text';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { dominantCurrency } from '@/hooks/useCurrencyView';
import { useTransactions } from '@/hooks/useTransactions';
import { ExportError, exportTransactions, type ExportFormat, type QuickPick } from '@/lib/export';
import { fromISODate, intlLocale, toISODate } from '@/lib/format';
import {
  grantExportUnlock,
  isExportUnlocked,
  isRewardedReady,
  prepareRewarded,
  showRewardedAd,
} from '@/lib/rewardedAd';
import { getTotals } from '@/lib/transactions';
import { useAppStore } from '@/stores/useAppStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Locale, Transaction } from '@/types';

/** Hızlı seçim → {from, to} ISO aralığı (yerel saat). */
function rangeFor(pick: QuickPick): { from: string; to: string } {
  const now = new Date();
  const today = toISODate(now);
  const y = now.getFullYear();
  const m = now.getMonth();

  switch (pick) {
    case 'thisMonth':
      return { from: toISODate(new Date(y, m, 1)), to: today };
    case 'lastMonth':
      return { from: toISODate(new Date(y, m - 1, 1)), to: toISODate(new Date(y, m, 0)) };
    case 'thisYear':
      return { from: toISODate(new Date(y, 0, 1)), to: today };
    case 'last3Months': {
      // Gün hedef ayın son gününe kırpılır: 31 May → 28/29 Şub (yoksa Date taşar → 3 Mar).
      const lastDayOfTarget = new Date(y, m - 2, 0).getDate();
      const day = Math.min(now.getDate(), lastDayOfTarget);
      return { from: toISODate(new Date(y, m - 3, day)), to: today };
    }
    case 'allTime':
      return { from: '2000-01-01', to: today };
  }
}

const QUICK_PICKS: QuickPick[] = ['thisMonth', 'lastMonth', 'last3Months', 'thisYear', 'allTime'];

const BAR_COUNT = 12;

/** Kısa tarih "1 Oca 2026" / "Jan 1, 2026". */
function formatShortDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { day: 'numeric', month: 'short', year: 'numeric' }).format(
    fromISODate(iso)
  );
}

/**
 * Önizleme mini grafiği: aralığı (ilk işlemden itibaren) 12 eşit dilime böler, her dilimdeki
 * işlem sayısını 0..1 oranına çevirir. Yalnızca ekranın zaten yüklediği listeden hesaplanır.
 */
function activityBars(transactions: Transaction[], from: string, to: string): number[] {
  if (transactions.length === 0) return Array.from({ length: BAR_COUNT }, () => 0);
  const earliest = transactions.reduce((min, tx) => (tx.date < min ? tx.date : min), to);
  const start = fromISODate(earliest > from ? earliest : from).getTime();
  const end = fromISODate(to).getTime();
  const span = Math.max(1, end - start + 1);
  const counts = Array.from({ length: BAR_COUNT }, () => 0);
  for (const tx of transactions) {
    const ts = fromISODate(tx.date).getTime();
    const idx = Math.min(BAR_COUNT - 1, Math.max(0, Math.floor(((ts - start) / span) * BAR_COUNT)));
    counts[idx] += 1;
  }
  const max = Math.max(...counts, 1);
  return counts.map((c) => c / max);
}

/**
 * Veri dışa aktarma modal'ı (brief 5 madde 2). Tarih aralığı + format → CSV/PDF üret → share sheet.
 */
export default function ExportScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const mainCurrency = useMainCurrency();
  const adsAllowed = useAppStore((s) => s.adsAllowed);

  // Ekran açılınca ödüllü reklamı hazırla (ilk yükleme başarısız olduysa yeniden dener).
  useEffect(() => {
    prepareRewarded();
  }, []);

  const initial = rangeFor('thisYear');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [activePick, setActivePick] = useState<QuickPick | null>('thisYear');
  const [format, setFormat] = useState<ExportFormat>('csv');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  const invalidRange = to < from;

  const { data: transactions = [] } = useTransactions(
    invalidRange ? undefined : { from, to }
  );
  const countLabel = useMemo(() => {
    if (invalidRange) return null;
    return transactions.length === 0
      ? t('export.noData')
      : t('export.transactionCount', { count: transactions.length });
  }, [invalidRange, transactions.length, t]);

  // Önizleme ana para biriminde; o dönemde kaydı yoksa en çok kaydı olan para biriminde.
  const summaryCurrency =
    transactions.length === 0 || transactions.some((tx) => tx.currency === mainCurrency)
      ? mainCurrency
      : (dominantCurrency(transactions) ?? mainCurrency);
  const totals = useMemo(
    () => (invalidRange ? null : getTotals(transactions, summaryCurrency)),
    [invalidRange, transactions, summaryCurrency]
  );
  // Sayı tüm aktarılacak işlemleri kapsar, toplamlar yalnızca summaryCurrency: kapsam notla yazılır.
  const hasOtherCurrencies = transactions.some((tx) => tx.currency !== summaryCurrency);
  const bars = useMemo(
    () => (invalidRange ? activityBars([], from, to) : activityBars(transactions, from, to)),
    [invalidRange, transactions, from, to]
  );

  const applyPick = (pick: QuickPick) => {
    const range = rangeFor(pick);
    setFrom(range.from);
    setTo(range.to);
    setActivePick(pick);
    setError('');
  };

  const onChangeFrom = (iso: string) => {
    setFrom(iso);
    setActivePick(null);
    setError('');
  };
  const onChangeTo = (iso: string) => {
    setTo(iso);
    setActivePick(null);
    setError('');
  };

  const onPickDate = (iso: string) => {
    if (picking === 'from') onChangeFrom(iso);
    else if (picking === 'to') onChangeTo(iso);
  };

  // Ödüllü video: kullanıcı onaylarsa izletilir; izlediyse bir süre (EXPORT_UNLOCK_MS) tekrar
  // sorulmaz. Reklam hazır değilse / consent yoksa / web'deyse export ENGELLENMEZ (fail-open).
  const watchThenExport = async () => {
    setExporting(true);
    const result = await showRewardedAd();
    if (result === 'dismissed') {
      busyRef.current = false;
      setExporting(false);
      setError(t('errors.export.rewardedIncomplete'));
      return;
    }
    if (result === 'earned') {
      grantExportUnlock();
    }
    await runExport();
  };

  // Tek akış: çift dokunuş / ikinci uyarı ikinci bir reklam + paylaşım sayfası açmasın.
  const busyRef = useRef(false);

  const onSubmit = () => {
    if (busyRef.current) return;
    setError('');
    if (invalidRange) {
      setError(t('errors.export.invalidDateRange'));
      return;
    }
    if (adsAllowed && !isExportUnlocked() && isRewardedReady()) {
      busyRef.current = true;
      Alert.alert(
        t('export.rewardedTitle'),
        t('export.rewardedBody'),
        [
          { text: t('common.cancel'), style: 'cancel', onPress: () => (busyRef.current = false) },
          { text: t('export.rewardedWatch'), onPress: () => void watchThenExport() },
        ],
        { cancelable: true, onDismiss: () => (busyRef.current = false) }
      );
      return;
    }
    busyRef.current = true;
    void runExport();
  };

  const runExport = async () => {
    setExporting(true);
    try {
      await exportTransactions({
        from,
        to,
        format,
        locale,
        t,
        // Özet toplamları AKTİF raporlama para biriminde (dashboard/analiz ile tutarlı);
        // işlem satırları kendi currency'siyle kalır. PDF başlığı hangi para biriminde
        // olduğunu yazar (bkz. lib/export.ts).
        currency: mainCurrency,
      });
    } catch (e) {
      if (e instanceof ExportError) {
        setError(
          e.code === 'NO_TRANSACTIONS'
            ? t('errors.export.noTransactions')
            : e.code === 'SHARING_UNAVAILABLE'
              ? t('errors.export.sharingUnavailable')
              : t('errors.export.failed')
        );
      } else {
        setError(t('errors.export.failed'));
      }
    } finally {
      setExporting(false);
      busyRef.current = false;
    }
  };

  const showRewardHint = adsAllowed && !isExportUnlocked() && isRewardedReady();

  return (
    <SheetScreen
      title={t('export.title')}
      footer={
        <>
          <Button
            label={exporting ? t('export.exporting') : t('export.submit')}
            icon="download"
            loading={exporting}
            disabled={invalidRange || transactions.length === 0}
            onPress={onSubmit}
          />
          {showRewardHint ? (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.center}>
              {t('export.rewardedHint', { defaultValue: 'Aktarmadan önce kısa bir video izlenir' })}
            </Text>
          ) : null}
        </>
      }
    >
      {/* Mürekkep rapor önizlemesi */}
      <View style={[styles.preview, { backgroundColor: colors.hero }]}>
        <View style={styles.previewHead}>
          <Text variant="labelMd" style={{ color: colors.onHeroVariant }}>
            {t('export.previewTitle', { defaultValue: 'Rapor önizlemesi' })}
          </Text>
          <View style={styles.previewRange}>
            <Icon name="calendar" size={15} color={colors.onHeroVariant} strokeWidth={1.9} />
            <Text variant="labelSm" style={[styles.rangeText, { color: colors.onHero }]} numberOfLines={1}>
              {`${formatShortDate(from, locale)} – ${formatShortDate(to, locale)}`}
            </Text>
          </View>
        </View>

        {invalidRange || transactions.length === 0 ? (
          <Text variant="bodyLg" style={{ color: colors.onHero }}>
            {invalidRange ? t('errors.export.invalidDateRange') : countLabel}
          </Text>
        ) : (
          <View style={styles.countRow} accessible accessibilityLabel={countLabel ?? undefined}>
            <Text style={[styles.count, { color: colors.onHero }]}>{transactions.length}</Text>
            <Text variant="bodyLg" style={[styles.unit, { color: colors.onHeroVariant }]}>
              {t('export.transactionsUnit', { count: transactions.length, defaultValue: 'işlem' })}
            </Text>
          </View>
        )}

        <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {bars.map((ratio, i) => (
            <View
              key={i}
              style={[
                styles.bar,
                {
                  height: `${Math.max(8, ratio * 100)}%`,
                  backgroundColor: i === bars.length - 1 && ratio > 0 ? colors.accent : colors.onHeroVariant,
                  opacity: i === bars.length - 1 && ratio > 0 ? 1 : 0.35,
                },
              ]}
            />
          ))}
        </View>

        {totals ? (
          <View style={styles.totalsRow}>
            <View style={styles.totalCol}>
              <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                {t('export.kindIncome')}
              </Text>
              <AmountText
                amount={totals.income}
                currency={summaryCurrency}
                locale={locale}
                size={16}
                color={colors.onHero}
                dimColor={colors.onHeroVariant}
              />
            </View>
            <View style={styles.totalCol}>
              <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
                {t('export.kindExpense')}
              </Text>
              <AmountText
                amount={totals.expense}
                currency={summaryCurrency}
                locale={locale}
                size={16}
                color={colors.onHero}
                dimColor={colors.onHeroVariant}
              />
            </View>
          </View>
        ) : null}
        {totals && hasOtherCurrencies ? (
          <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
            {t('export.totalsOnlyCurrency', { currency: summaryCurrency })}
          </Text>
        ) : null}
      </View>

      {/* Dönem: hızlı seçim + başlangıç/bitiş */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('export.dateRange')}</Text>
        <View style={styles.chips}>
          {QUICK_PICKS.map((pick) => (
            <Chip
              tone="filled"
              key={pick}
              label={t(`export.quickPicks.${pick}`)}
              selected={activePick === pick}
              onPress={() => applyPick(pick)}
            />
          ))}
        </View>
        <View style={[styles.dateTrack, { backgroundColor: colors.background }]}>
          <DateTile
            label={t('export.from')}
            value={formatShortDate(from, locale)}
            active={picking === 'from'}
            onPress={() => setPicking((p) => (p === 'from' ? null : 'from'))}
          />
          <Icon name="chevron-right" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
          <DateTile
            label={t('export.to')}
            value={formatShortDate(to, locale)}
            active={picking === 'to'}
            onPress={() => setPicking((p) => (p === 'to' ? null : 'to'))}
          />
        </View>
        <PlatformDatePicker
          visible={picking !== null}
          value={picking === 'to' ? to : from}
          minimumDate={picking === 'to' ? from : undefined}
          onChange={onPickDate}
          onClose={() => setPicking(null)}
        />
      </View>

      {/* Format */}
      <View style={styles.section}>
        <Text variant="labelMd">{t('export.format')}</Text>
        <View style={styles.formatRow}>
          <FormatTile
            title="CSV"
            hint={t('export.formatCsvHint', { defaultValue: 'Excel uyumlu' })}
            a11yLabel={t('export.formatCsv')}
            icon="file-spreadsheet"
            selected={format === 'csv'}
            onPress={() => setFormat('csv')}
          />
          <FormatTile
            title="PDF"
            hint={t('export.formatPdfHint', { defaultValue: 'Rapor' })}
            a11yLabel={t('export.formatPdf')}
            icon="file-text"
            selected={format === 'pdf'}
            onPress={() => setFormat('pdf')}
          />
        </View>
      </View>

      {error ? <ErrorText style={styles.center}>{error}</ErrorText> : null}
    </SheetScreen>
  );
}

/** Başlangıç / bitiş karosu (yan yana). */
function DateTile({
  label,
  value,
  active,
  onPress,
}: {
  label: string;
  value: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityState={{ expanded: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dateTile,
        {
          backgroundColor: colors.surfaceContainerLowest,
          borderColor: active ? colors.onSurface : 'transparent',
        },
        pressed && styles.pressed,
      ]}
    >
      <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="bodyMd" numberOfLines={1} style={styles.semibold}>
        {value}
      </Text>
    </Pressable>
  );
}

/** Büyük format karosu: seçili = mürekkep zemin + lime onay. */
function FormatTile({
  title,
  hint,
  a11yLabel,
  icon,
  selected,
  onPress,
}: {
  title: string;
  hint: string;
  a11yLabel: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.formatTile,
        { backgroundColor: selected ? colors.hero : colors.background },
        pressed && styles.pressed,
      ]}
    >
      {selected ? (
        <View style={[styles.check, { backgroundColor: colors.accent }]}>
          <Icon name="check" size={13} color={colors.onAccent} strokeWidth={3} />
        </View>
      ) : null}
      <View
        style={[
          styles.formatIcon,
          { backgroundColor: selected ? colors.heroContainer : colors.surfaceContainerLowest },
        ]}
      >
        <Icon name={icon} size={22} color={selected ? colors.accent : colors.onSurface} strokeWidth={1.9} />
      </View>
      <View style={styles.formatTexts}>
        <Text variant="bodyLg" style={[styles.semibold, { color: selected ? colors.onHero : colors.onSurface }]}>
          {title}
        </Text>
        <Text variant="labelSm" style={{ color: selected ? colors.onHeroVariant : colors.onSurfaceVariant }}>
          {hint}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md - 2 },
  center: { textAlign: 'center' },
  semibold: { fontFamily: 'Geist_600SemiBold', fontWeight: '600' },
  preview: {
    gap: spacing.md + 2,
    padding: spacing.xl - 4,
    borderRadius: radii.xl,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rangeText: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
  unit: { fontSize: 16, lineHeight: 22 },
  previewRange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 1,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md - 2,
  },
  count: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    height: 44,
  },
  bar: {
    flex: 1,
    borderRadius: 3,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: spacing.md - 2,
  },
  totalCol: {
    flex: 1,
    gap: 2,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  dateTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs + 2,
    borderRadius: radii.lg + 2,
  },
  dateTile: {
    flex: 1,
    gap: 2,
    paddingVertical: spacing.md - 2,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  formatRow: {
    flexDirection: 'row',
    gap: spacing.md - 2,
  },
  formatTile: {
    flex: 1,
    gap: spacing.md + 2,
    padding: spacing.lg,
    borderRadius: 20,
  },
  check: {
    position: 'absolute',
    right: spacing.md,
    top: spacing.md,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatTexts: { gap: 2 },
  pressed: { opacity: 0.85 },
});
