import * as Crypto from 'expo-crypto';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AccountRow } from '@/components/accounts/AccountRow';
import { accountName } from '@/components/accounts/accountMeta';
import { PaperGroup } from '@/components/forms/PaperGroup';
import { PickerRow } from '@/components/forms/PickerRow';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { AmountText } from '@/components/ui/AmountText';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useAccounts } from '@/hooks/useAccounts';
import { useCategories } from '@/hooks/useCategories';
import { useImportBatches, useImportTransactions, useUndoImport } from '@/hooks/useImports';
import { useTransactions } from '@/hooks/useTransactions';
import { categoryLabel } from '@/lib/categories';
import { buildCategoryModel, suggestCategory } from '@/lib/categorySuggest';
import { formatShortDate } from '@/lib/format';
import {
  buildRows,
  detectDateFormat,
  detectHeaderRow,
  detectNumberLocale,
  duplicateStatuses,
  guessMapping,
  importKeys,
  type DateFormat,
  type DuplicateStatus,
  type ImportOptions,
  type ImportRow,
  type Mapping,
  type Table,
} from '@/lib/importParse';
import {
  ImportFileError,
  MAX_IMPORT_ROWS,
  hashImportKeys,
  readImportFile,
  type ImportSource,
} from '@/lib/imports';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category } from '@/types';
import type { Account } from '@/types/account';
import { PremiumGate } from '@/components/premium/PremiumGate';
import { useRouter } from '@/lib/navigation';
import { withExternalActivity } from '@/lib/externalActivity';

type Loaded = { name: string; source: ImportSource; table: Table; headerRow: number };
type ReviewRow = ImportRow & { hash: string; status: DuplicateStatus; categoryId: string };
type Step = 'pick' | 'map' | 'review' | 'done';

const NONE = '-1';
const FILE_TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'text/plain',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

/**
 * CSV/Excel içe aktarma sihirbazı: dosya → sütun eşleme → önizleme (çift kayıt durumu, kategori
 * önerisi) → içe aktar → 7 gün geri alınabilir. Dosya cihazda okunur; sunucuya yalnızca
 * seçilen satırlar gider.
 */
/** Premium aracı: abonelik yoksa bilgi kartı gösterilir (kayıtlara erişim etkilenmez). */
export default function ImportScreenRoute() {
  const { t } = useTranslation();
  return (
    <PremiumGate feature="import.files" title={t('import.title')} sheet>
      <ImportScreen />
    </PremiumGate>
  );
}

function ImportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const lang = locale === 'tr' ? 'tr' : 'en';
  const { data: accounts = [] } = useAccounts();
  const { data: categories = [] } = useCategories();
  const { data: transactions = [] } = useTransactions();
  const batches = useImportBatches();
  const importMutation = useImportTransactions();
  const undo = useUndoImport();

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archivedAt), [accounts]);
  const [step, setStep] = useState<Step>('pick');
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<Loaded | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [split, setSplit] = useState(false);
  const [opts, setOpts] = useState<ImportOptions>({
    dateFormat: 'DMY',
    numberLocale: lang,
    sign: 'negativeExpense',
  });
  const [accountId, setAccountId] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewRow[]>([]);
  const [errorCount, setErrorCount] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<{
    batchId: string;
    inserted: number;
    skipped: number;
  } | null>(null);
  const batchId = useRef<string | null>(null);

  const account: Account | null =
    activeAccounts.find((a) => a.id === accountId) ??
    activeAccounts.find((a) => a.isDefault) ??
    activeAccounts[0] ??
    null;
  const notReady = batches.data === null;

  // ---------- 1) dosya ----------
  const pickFile = async () => {
    // Native modül yalnızca kullanılınca yüklenir: eski uygulama sürümlerinde (modül yokken)
    // ekran açılışı çökmez, kullanıcıya güncelleme gerektiği söylenir.
    let DocumentPicker: typeof import('expo-document-picker');
    try {
      DocumentPicker = await import('expo-document-picker');
    } catch {
      Alert.alert(t('import.fileErrorTitle'), t('common.updateRequired'));
      return;
    }
    const res = await withExternalActivity(() =>
      DocumentPicker.getDocumentAsync({
        type: FILE_TYPES,
        copyToCacheDirectory: true,
        multiple: false,
      })
    );
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    setLoading(true);
    try {
      const { table, source } = await readImportFile(asset.uri, asset.name, asset.mimeType);
      const headerRow = detectHeaderRow(table);
      const guess = guessMapping(table[headerRow]);
      const body = table.slice(headerRow + 1);
      const col = (c: number | null) => (c == null ? [] : body.map((r) => r[c]));
      setFile({ name: asset.name, source, table, headerRow });
      setMapping(guess);
      setSplit(guess.amount == null && (guess.debit != null || guess.credit != null));
      setOpts({
        dateFormat: detectDateFormat(col(guess.date), lang),
        numberLocale: detectNumberLocale(
          [...col(guess.amount), ...col(guess.debit), ...col(guess.credit)],
          lang
        ),
        sign: 'negativeExpense',
      });
      setStep('map');
    } catch (e) {
      const reason = e instanceof ImportFileError ? e.reason : 'unreadable';
      Alert.alert(t('import.fileErrorTitle'), t(`import.fileError.${reason}`));
    } finally {
      setLoading(false);
    }
  };

  // ---------- 2) eşleme ----------
  const header = file?.table[file.headerRow] ?? [];
  const columnOptions = [
    { value: NONE, label: t('import.noColumn') },
    ...header.map((h, i) => ({
      value: String(i),
      label: String(h ?? '').trim() || t('import.columnN', { n: i + 1 }),
    })),
  ];
  const setCol = (key: keyof Mapping) => (v: string) =>
    setMapping((m) => (m ? { ...m, [key]: v === NONE ? null : Number(v) } : m));
  const colValue = (c: number | null) => (c == null ? NONE : String(c));
  const effectiveMapping: Mapping | null = mapping
    ? split
      ? { ...mapping, amount: null }
      : { ...mapping, debit: null, credit: null }
    : null;
  const preview = useMemo(
    () =>
      file && effectiveMapping
        ? buildRows(file.table, file.headerRow, effectiveMapping, opts)
        : { rows: [], errors: [] },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [file, mapping, split, opts]
  );
  const canPreview =
    !!effectiveMapping &&
    effectiveMapping.date != null &&
    (split
      ? effectiveMapping.debit != null || effectiveMapping.credit != null
      : effectiveMapping.amount != null) &&
    preview.rows.length > 0 &&
    !!account;

  const fallbackCategory = (kind: 'income' | 'expense'): Category | undefined =>
    kind === 'expense'
      ? (categories.find((c) => c.name === 'dashboard.categories.other') ??
        categories.find((c) => c.kind === 'expense'))
      : [...categories]
          .filter((c) => c.kind === 'income')
          .sort((a, b) => a.sortOrder - b.sortOrder)[0];

  const goReview = async () => {
    if (!account || !file) return;
    if (preview.rows.length > MAX_IMPORT_ROWS) {
      Alert.alert(t('import.tooManyRows', { max: MAX_IMPORT_ROWS }));
      return;
    }
    setLoading(true);
    try {
      const rows = preview.rows;
      const hashes = await hashImportKeys(importKeys(rows, account.id));
      const statuses = duplicateStatuses(rows, hashes, transactions, account.id, account.isDefault);
      const model = buildCategoryModel(transactions);
      const suggestable = categories.filter((c) => c.name !== 'dashboard.categories.subscriptions');
      const next: ReviewRow[] = rows.map((r, i) => ({
        ...r,
        hash: hashes[i],
        status: statuses[i],
        categoryId:
          (r.description
            ? suggestCategory(model, r.description, r.kind, suggestable, (c) => categoryLabel(c, t))
                ?.categoryId
            : undefined) ??
          fallbackCategory(r.kind)?.id ??
          '',
      }));
      setReview(next);
      setErrorCount(preview.errors.length);
      setSelected(
        new Set(
          next.flatMap((r, i) =>
            (r.status === 'new' || r.status === 'possible') && r.categoryId ? [i] : []
          )
        )
      );
      batchId.current = Crypto.randomUUID();
      setStep('review');
    } finally {
      setLoading(false);
    }
  };

  // ---------- 3) içe aktar ----------
  const counts = useMemo(() => {
    const c = { new: 0, possible: 0, likely: 0, imported: 0 };
    for (const r of review) c[r.status]++;
    return c;
  }, [review]);

  const runImport = () => {
    if (!account || !file || !batchId.current) return;
    const rows = review
      .filter((_, i) => selected.has(i))
      .map((r) => ({
        categoryId: r.categoryId,
        amount: r.amount,
        kind: r.kind,
        date: r.date,
        note: r.description || null,
        hash: r.hash,
      }));
    const id = batchId.current;
    importMutation.mutate(
      { batchId: id, fileName: file.name, source: file.source, accountId: account.id, rows },
      {
        onSuccess: (res) => {
          setResult({ batchId: id, ...res });
          setStep('done');
        },
        onError: () => Alert.alert(t('import.failed')),
      }
    );
  };

  const confirmUndo = (id: string, count: number) =>
    Alert.alert(t('import.undoTitle'), t('import.undoMessage', { count }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('import.undo'),
        style: 'destructive',
        onPress: () =>
          undo.mutate(id, {
            onSuccess: () => {
              if (step === 'done') router.back();
            },
            onError: () => Alert.alert(t('import.undoFailed')),
          }),
      },
    ]);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const selectedCount = selected.size;

  // ---------- görünüm ----------
  if (step === 'review') {
    return (
      <SheetScreen
        title={t('import.reviewTitle')}
        subtitle={file?.name}
        scroll={false}
        onClose={() => setStep('map')}
        footer={
          <>
            {!isOnline ? (
              <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
                {t('import.needsOnline')}
              </Text>
            ) : null}
            <SubmitButton
              label={t('import.importN', { count: selectedCount })}
              loading={importMutation.isPending}
              disabled={selectedCount === 0 || !isOnline || importMutation.isPending}
              onPress={runImport}
            />
          </>
        }
      >
        <FlatList
          data={review}
          keyExtractor={(r) => `${r.line}`}
          initialNumToRender={20}
          windowSize={7}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.reviewHead}>
              <Text variant="bodyMd" color="onSurfaceVariant">
                {t('import.summary', {
                  total: review.length,
                  fresh: counts.new + counts.possible,
                  likely: counts.likely,
                  imported: counts.imported,
                })}
              </Text>
              {errorCount > 0 ? (
                <Text variant="labelSm" color="onSurfaceVariant">
                  {t('import.unreadable', { count: errorCount })}
                </Text>
              ) : null}
              {account ? (
                <Text variant="labelSm" color="onSurfaceVariant">
                  {t('import.intoAccount', {
                    name: accountName(account, t),
                    currency: account.currency,
                  })}
                </Text>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => {
            const cat = categoryById.get(item.categoryId);
            const disabled = item.status === 'imported' || !item.categoryId;
            const checked = selected.has(index);
            const flag =
              item.status === 'imported'
                ? t('import.status.imported')
                : item.status === 'likely'
                  ? t('import.status.likely')
                  : item.status === 'possible'
                    ? t('import.status.possible')
                    : null;
            return (
              <Pressable
                disabled={disabled}
                onPress={() =>
                  setSelected((s) => {
                    const n = new Set(s);
                    if (n.has(index)) n.delete(index);
                    else n.add(index);
                    return n;
                  })
                }
                style={[styles.row, disabled && styles.disabled]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled }}
              >
                <Checkbox
                  value={checked}
                  onValueChange={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (n.has(index)) n.delete(index);
                      else n.add(index);
                      return n;
                    })
                  }
                  accessibilityLabel={item.description || t('import.noDescription')}
                />
                <View style={styles.rowText}>
                  <Text variant="labelMd" numberOfLines={1} style={styles.rowTitle}>
                    {item.description || (cat ? categoryLabel(cat, t) : t('import.noDescription'))}
                  </Text>
                  <Text
                    variant="labelSm"
                    numberOfLines={1}
                    style={{ color: flag ? colors.tertiary : colors.onSurfaceVariant }}
                  >
                    {[formatShortDate(item.date, locale), cat ? categoryLabel(cat, t) : null, flag]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                </View>
                {account ? (
                  <AmountText
                    amount={item.kind === 'expense' ? -item.amount : item.amount}
                    currency={account.currency}
                    locale={locale}
                    size={15}
                    weight="600"
                    color={item.kind === 'income' ? colors.secondary : colors.onSurface}
                    dimColor={colors.onSurfaceVariant}
                  />
                ) : null}
              </Pressable>
            );
          }}
        />
      </SheetScreen>
    );
  }

  if (step === 'done' && result) {
    return (
      <SheetScreen
        title={t('import.doneTitle')}
        footer={<SubmitButton label={t('import.finish')} onPress={() => router.back()} />}
      >
        <View style={[styles.card, { backgroundColor: colors.background }]}>
          <Text variant="headlineMd">{t('import.doneInserted', { count: result.inserted })}</Text>
          {result.skipped > 0 ? (
            <Text variant="bodyMd" color="onSurfaceVariant">
              {t('import.doneSkipped', { count: result.skipped })}
            </Text>
          ) : null}
          <Text variant="labelSm" color="onSurfaceVariant">
            {t('import.undoHint')}
          </Text>
          {result.inserted > 0 ? (
            <Button
              label={t('import.undo')}
              variant="outline"
              icon="rotate-ccw"
              loading={undo.isPending}
              onPress={() => confirmUndo(result.batchId, result.inserted)}
            />
          ) : null}
        </View>
      </SheetScreen>
    );
  }

  if (step === 'map' && file && mapping) {
    const dateOptions: { value: DateFormat; label: string }[] = [
      { value: 'DMY', label: t('import.dateDMY') },
      { value: 'MDY', label: t('import.dateMDY') },
      { value: 'YMD', label: t('import.dateYMD') },
    ];
    return (
      <SheetScreen
        title={t('import.mapTitle')}
        subtitle={file.name}
        onClose={() => setStep('pick')}
        footer={
          <SubmitButton
            label={t('import.preview')}
            loading={loading}
            disabled={!canPreview || loading}
            onPress={goReview}
          />
        }
      >
        <View style={styles.gap}>
          <PaperGroup>
            <AccountRow
              accounts={activeAccounts}
              value={account?.id ?? null}
              onChange={(a) => setAccountId(a.id)}
              label={t('import.account')}
            />
            <PickerRow
              icon="calendar"
              label={t('import.dateColumn')}
              options={columnOptions}
              value={colValue(mapping.date)}
              onChange={setCol('date')}
            />
            <PickerRow
              icon="file-text"
              label={t('import.descriptionColumn')}
              options={columnOptions}
              value={colValue(mapping.description)}
              onChange={setCol('description')}
            />
            <PickerRow
              icon="calendar-range"
              label={t('import.dateFormat')}
              options={dateOptions}
              value={opts.dateFormat}
              onChange={(v) => setOpts((o) => ({ ...o, dateFormat: v }))}
            />
          </PaperGroup>

          <SegmentedControl
            options={[
              { value: 'single', label: t('import.singleAmount') },
              { value: 'split', label: t('import.splitAmount') },
            ]}
            value={split ? 'split' : 'single'}
            onChange={(v) => setSplit(v === 'split')}
          />

          <PaperGroup>
            {split ? (
              <PickerRow
                icon="arrow-up"
                label={t('import.debitColumn')}
                options={columnOptions}
                value={colValue(mapping.debit)}
                onChange={setCol('debit')}
              />
            ) : (
              <PickerRow
                icon="dollar-sign"
                label={t('import.amountColumn')}
                options={columnOptions}
                value={colValue(mapping.amount)}
                onChange={setCol('amount')}
              />
            )}
            {split ? (
              <PickerRow
                icon="arrow-down"
                label={t('import.creditColumn')}
                options={columnOptions}
                value={colValue(mapping.credit)}
                onChange={setCol('credit')}
              />
            ) : (
              <PickerRow
                icon="arrow-left-right"
                label={t('import.sign')}
                options={[
                  { value: 'negativeExpense', label: t('import.signNegative') },
                  { value: 'positiveExpense', label: t('import.signPositive') },
                ]}
                value={opts.sign}
                onChange={(v) => setOpts((o) => ({ ...o, sign: v }))}
              />
            )}
            <PickerRow
              icon="tag"
              label={t('import.typeColumn')}
              options={columnOptions}
              value={colValue(mapping.type)}
              onChange={setCol('type')}
            />
          </PaperGroup>

          {preview.rows.length > 0 && account ? (
            <ListGroup title={t('import.sample')} titleVariant="small">
              {preview.rows.slice(0, 3).map((r) => (
                <View key={r.line} style={styles.sampleRow}>
                  <Text variant="labelMd" numberOfLines={1} style={styles.flex}>
                    {`${formatShortDate(r.date, locale)}, ${r.description || t('import.noDescription')}`}
                  </Text>
                  <AmountText
                    amount={r.kind === 'expense' ? -r.amount : r.amount}
                    currency={account.currency}
                    locale={locale}
                    size={14}
                    weight="600"
                    color={r.kind === 'income' ? colors.secondary : colors.onSurface}
                    dimColor={colors.onSurfaceVariant}
                  />
                </View>
              ))}
            </ListGroup>
          ) : (
            <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
              {t('import.noRows')}
            </Text>
          )}
        </View>
      </SheetScreen>
    );
  }

  return (
    <SheetScreen title={t('import.title')}>
      <View style={styles.gap}>
        {/* Ana eylem: büyük dosya seçme alanı (Analiz'deki "Bütçe ekle" karosuyla aynı dil). Biçim ve
            sınırlar alanın içinde görünür kalır. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('import.pickFile')}, ${t('import.formats')}`}
          accessibilityState={{ disabled: loading || notReady || activeAccounts.length === 0, busy: loading }}
          disabled={loading || notReady || activeAccounts.length === 0}
          onPress={pickFile}
          style={({ pressed }) => [
            styles.dropZone,
            { borderColor: colors.outline, backgroundColor: colors.surfaceContainerLowest },
            pressed && styles.dropPressed,
            (notReady || activeAccounts.length === 0) && styles.dropDisabled,
          ]}
        >
          <View style={[styles.dropIcon, { backgroundColor: colors.accent }]}>
            {loading ? (
              <Spinner />
            ) : (
              <Icon name="file-spreadsheet" size={24} color={colors.onAccent} strokeWidth={1.9} />
            )}
          </View>
          <Text variant="titleSm">{t('import.pickFile')}</Text>
          <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
            {t('import.formats')}
          </Text>
        </Pressable>

        {/* Sonraki adımlar gerçekten sırayla yapılır: eşleştir → önizle ve ekle. */}
        {/* Bilgi satırları dokunulmaz: karo yok, karosuz ikincil glif (sistem ikonu dili). */}
        <ListGroup inset={STEP_INSET}>
          {(
            [
              ['arrow-left-right', 'import.steps.map', null],
              ['check', 'import.steps.review', null],
            ] as const
          ).map(([icon, title, hint]) => (
            <View key={title} style={styles.sampleRow}>
              <View style={styles.stepGlyph}>
                <Icon name={icon} size={20} color={colors.onSurfaceVariant} strokeWidth={1.9} />
              </View>
              <View style={styles.flex}>
                <Text variant="labelMd">{t(title)}</Text>
                {hint ? (
                  <Text variant="labelSm" color="onSurfaceVariant">
                    {t(hint)}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </ListGroup>
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
          {t('import.privacy')}
        </Text>
        {notReady ? (
          <Text variant="labelSm" color="onSurfaceVariant" style={styles.centered}>
            {t('import.notReady')}
          </Text>
        ) : null}
        {batches.isLoading ? <Spinner /> : null}
        {batches.data && batches.data.length > 0 ? (
          <ListGroup title={t('import.recent')} titleVariant="small">
            {batches.data.map((b) => {
              const acc = accounts.find((a) => a.id === b.accountId);
              return (
                <View key={b.id} style={styles.sampleRow}>
                  <View style={styles.flex}>
                    <Text variant="labelMd" numberOfLines={1}>
                      {b.fileName ?? t('import.title')}
                    </Text>
                    <Text variant="labelSm" color="onSurfaceVariant" numberOfLines={1}>
                      {[
                        formatShortDate(b.createdAt.slice(0, 10), locale),
                        t('import.rowsCount', { count: b.rowCount }),
                        acc ? accountName(acc, t) : null,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </Text>
                  </View>
                  <Button
                    label={t('import.undo')}
                    variant="ghost"
                    disabled={!isOnline || undo.isPending}
                    onPress={() => confirmUndo(b.id, b.rowCount)}
                  />
                </View>
              );
            })}
          </ListGroup>
        ) : null}
      </View>
    </SheetScreen>
  );
}

/** Adım satırlarında ayırıcı metin hizasından başlar: padding + glif + boşluk. */
const STEP_INSET = spacing.lg + 22 + spacing.md;

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  dropZone: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 28,
    paddingHorizontal: spacing.lg,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  dropPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  dropDisabled: { opacity: 0.5 },
  dropIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  flex: { flex: 1 },
  centered: { textAlign: 'center' },
  card: { borderRadius: radii.xl - 4, padding: spacing.lg, gap: spacing.sm },
  list: { paddingBottom: spacing.xl },
  reviewHead: { gap: 4, paddingBottom: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingVertical: 8,
  },
  disabled: { opacity: 0.45 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15 },
  stepGlyph: { width: 22, alignItems: 'center' },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
});
