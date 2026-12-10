import { zodResolver } from '@hookform/resolvers/zod';
import * as Crypto from 'expo-crypto';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeInDown, Keyframe, useReducedMotion } from 'react-native-reanimated';

import { AccountRow } from '@/components/accounts/AccountRow';
import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { PaperGroup } from '@/components/forms/PaperGroup';
import { accountName } from '@/components/accounts/accountMeta';
import { AmountInput } from '@/components/quick-add/AmountInput';
import { CategoryEditModal } from '@/components/quick-add/CategoryEditModal';
import { CategoryPicker } from '@/components/quick-add/CategoryPicker';
import { CurrencyChip } from '@/components/quick-add/CurrencyChip';
import { DateRow } from '@/components/quick-add/DateRow';
import { KindToggle } from '@/components/quick-add/KindToggle';
import { NoteInput } from '@/components/quick-add/NoteInput';
import { RecurringConfig, defaultRecurringRule } from '@/components/quick-add/RecurringConfig';
import { RecurringToggle } from '@/components/quick-add/RecurringToggle';
import { SmartEntryRow } from '@/components/quick-add/SmartEntryRow';
import { SubmitButton } from '@/components/quick-add/SubmitButton';
import { AmountText } from '@/components/ui/AmountText';
import { Chip } from '@/components/ui/Chip';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon } from '@/components/ui/Icon';
import { SheetScreen } from '@/components/ui/SheetScreen';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { InstallmentCountRow } from '@/components/quick-add/InstallmentCountRow';
import { useAccounts } from '@/hooks/useAccounts';
import { useCreateInstallmentPlan } from '@/hooks/useInstallments';
import { categoryLabel } from '@/lib/categories';
import { splitInstallments } from '@/lib/installments';
import { useCategories } from '@/hooks/useCategories';
import { useProfile } from '@/hooks/useProfile';
import { useCreateRecurringRule } from '@/hooks/useRecurringRules';
import { useCreateTransaction, useTransactions } from '@/hooks/useTransactions';
import { buildCategoryModel, suggestCategory } from '@/lib/categorySuggest';
import { captureReceipt, type ReceiptSource } from '@/lib/receiptCapture';
import { parseReceiptText } from '@/lib/receiptParse';
import {
  abortListening,
  downloadVoiceModel,
  voiceSupported,
  listenOnce,
  stopListening,
} from '@/lib/voiceCapture';
import { formatAbsoluteDate, formatCurrency, fromISODate, toISODate } from '@/lib/format';
import { fromCents, toCents } from '@/lib/money';
import { countOccurrencesUpTo, nextOccurrenceDate } from '@/lib/recurring';
import { maybeShowInterstitial } from '@/lib/interstitialAd';
import { foldText, parseTransactionText, type ParsedTransaction } from '@/lib/textParse';
import { SERVICE_ICONS } from '@/components/subscriptions/ServiceIconPicker';
import { quickAddSchema, type QuickAddForm } from '@/lib/validation';
import { useAppStore } from '@/stores/useAppStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import type { Category, CategoryKind, Currency, Locale } from '@/types';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRequirePremium } from '@/components/premium/PremiumGate';
import { useRouter } from '@/lib/navigation';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { appAlert } from '@/lib/appAlert';

/** Başarılı kayıttan sonra kısa onay ekranı süresi (ms). */
const SUCCESS_HOLD_MS = 900;

type SuccessInfo = {
  amount: number;
  currency: Currency;
  kind: CategoryKind;
  categoryName: string | null;
};

/**
 * Quick Add modal (Design B: QuickAdd / QuickAddRecurring / QuickAddSuccess).
 * Beyaz sheet: Gider/Gelir anahtarı, büyük ortalanmış tutar + para birimi hapı, 4 sütun nötr
 * kategori ızgarası, #F2F3F5 grupta Tarih / Not / Tekrarla, yapışkan mürekkep "İşlemi kaydet".
 * Online başarılı kayıtta
 * kısa bir onay ekranı gösterilir, ardından eskisiyle AYNI navigasyon (+ reklam) çalışır.
 */
export default function QuickAddScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const isOnline = useNetworkStore((s) => s.isOnline);

  const { data: categories, isLoading: categoriesLoading } = useCategories();
  const { data: profile } = useProfile();
  const mainCurrency = useMainCurrency();
  const createTransaction = useCreateTransaction();
  const createRecurringRule = useCreateRecurringRule();
  const { data: accounts = [] } = useAccounts();
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archivedAt), [accounts]);
  // null → para biriminin varsayılan hesabı (DB de aynı kuralla bağlar).
  const [accountId, setAccountId] = useState<string | null>(null);
  const createInstallmentPlan = useCreateInstallmentPlan();
  // 1 = tek çekim. Yalnızca kredi kartı giderinde görünür (0019).
  const [installmentCount, setInstallmentCount] = useState(1);
  // Taksit planının istemci kimliği: çift dokunma / yeniden deneme tek plan oluşturur.
  const installmentRequestId = useRef<string | null>(null);

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  // Izgarada kullanıcı kategorisine uzun basınca açılan düzenleme sheet'i (silme yalnız orada, onaylı).
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const [formError, setFormError] = useState('');
  // Çevrimdışıyken mutation PAUSED kalır; `isPending` true olsa bile butonun `loading`
  // prop'u `isOnline` ile kapatıldığı için buton kilitlenmiyordu → çift dokunma iki ayrı
  // onSubmit çalıştırıyordu. Bu bayrak ağ durumundan BAĞIMSIZ olarak ikinci gönderimi keser.
  const [submitting, setSubmitting] = useState(false);

  /**
   * Recurring oluşturmanın idempotency anahtarı (RPC'deki
   * `recurring_rules(user_id, client_request_id)` partial unique index'iyle eşleşir).
   *
   * Gönderim NİYETİNE bağlıdır, çağrıya değil: aynı kayıt için ikinci bir deneme (çift
   * dokunma, kullanıcı tetikli retry) AYNI anahtarı kullanır → DB ikinci rule'u yaratmaz.
   * Başarıdan sonra sıfırlanır, böylece sonraki YENİ kayıt taze bir anahtar alır.
   * (React Query'nin kendi ağ retry'ı zaten aynı `variables`'ı tekrar kullanır.)
   */
  const recurringRequestId = useRef<string | null>(null);

  /**
   * Başarı onay ekranı (yalnızca görsel). Kayıt TAMAMLANDIKTAN sonra gösterilir; süre dolunca
   * (ya da ekrana dokununca) daha önce doğrudan çalışan adımlar aynı sırayla çalışır:
   * router.back() → (düz işlemse) maybeShowInterstitial(). Kullanıcı bu sırada sheet'i kendisi
   * kapatırsa (swipe / geri tuşu) navigasyon zaten olmuştur → yalnızca reklam adımı çalışır.
   */
  const [success, setSuccess] = useState<SuccessInfo | null>(null);
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const afterSuccess = useRef<{ isRecurring: boolean } | null>(null);

  // Widget'taki "+" ile doğrudan açıldığında arkada ekran olmayabilir: ana sayfaya dön.
  const closeSheet = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const finishSuccess = () => {
    const pending = afterSuccess.current;
    if (!pending) return;
    afterSuccess.current = null;
    if (successTimer.current) {
      clearTimeout(successTimer.current);
      successTimer.current = null;
    }
    closeSheet();
    // Reklam yalnızca düz işlem eklemede (recurring kural değil) tetiklenir; frequency
    // cap (her 3 işlem + min 90 sn) interstitialAd servisinde kontrol edilir. Web'de no-op.
    if (!pending.isRecurring) {
      void maybeShowInterstitial();
    }
  };

  useEffect(
    () => () => {
      // Onay ekranı sırasında sheet dışarıdan kapandıysa: zamanlayıcıyı iptal et, navigasyon
      // tekrarlanmaz (ekran zaten kapandı) ama reklam adımı atlanmaz.
      if (successTimer.current) clearTimeout(successTimer.current);
      const pending = afterSuccess.current;
      afterSuccess.current = null;
      if (pending && !pending.isRecurring) {
        void maybeShowInterstitial();
      }
    },
    []
  );

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { isValid },
  } = useForm<QuickAddForm>({
    resolver: zodResolver(quickAddSchema),
    mode: 'onChange',
    defaultValues: {
      kind: 'expense',
      amount: 0,
      categoryId: '',
      currency: 'TRY',
      date: toISODate(new Date()),
      note: '',
      recurring: false,
      recurringRule: null,
    },
  });

  const kind = watch('kind');
  const recurring = watch('recurring');
  const recurringRule = watch('recurringRule');

  // Profil yüklenince ana para birimini uygula (kullanıcı henüz dokunmadıysa).
  const currencyInitialized = useRef(false);
  useEffect(() => {
    if (!currencyInitialized.current && profile) {
      currencyInitialized.current = true;
      setValue('currency', mainCurrency);
    }
  }, [profile, mainCurrency, setValue]);

  /**
   * Başlangıç GELECEKTE mi? Bu, hangi kaydetme yolunun kullanılacağını belirler.
   *
   * RPC (`create_recurring_rule_with_initial_transaction`) initial transaction'ı KOŞULSUZ
   * olarak `p_initial_transaction_date`'e yazar — start_date ile karşılaştırma YAPMAZ. Bu
   * yüzden "bugün 1 Temmuz, başlangıç 3 Temmuz" durumunda RPC bugüne kayıt atardı. Gelecek
   * başlangıçta düz insert kullanılır; ilk işlemi scheduler başlangıç tarihinde üretir.
   */
  const todayISODate = toISODate(new Date());
  // Başlangıç TAM BUGÜN mü? Yalnızca bu durumda bugüne bir "ilk ödeme" işlemi yazılır
  // (kira: "bugün ödedim, her ayın 1'inde tekrarlasın" — kural bugün ateşlemese bile).
  // Geçmiş/gelecek başlangıçta bugüne kayıt YAZILMAZ; occurrence'lar catch-up/scheduler'dan gelir.
  const startIsToday = !!recurringRule && recurringRule.startDate === todayISODate;
  const isPastStart = !!recurringRule && recurringRule.startDate < todayISODate;

  /**
   * Kaydetmeden önce ne olacağını gösterir:
   *  - Geçmiş başlangıç → "Geçmiş tarihli başlangıç: N işlem oluşturulacak (X'ten itibaren)".
   *    N, catch-up'ın gerçekte üreteceği occurrence sayısıdır (DB penceresiyle aynı sınır).
   *  - Bugün/gelecek başlangıç → "İlk kayıt: X · Sonraki tekrar: Y".
   * Tarihler scheduler'ın gerçek occurrence'larıyla birebir (nextOccurrenceDate).
   */
  const scheduleSummary = useMemo(() => {
    if (!recurringRule) return '';
    const shape = {
      frequency: recurringRule.frequency,
      dayOfWeek: recurringRule.dayOfWeek ?? null,
      dayOfMonth: recurringRule.dayOfMonth ?? null,
      monthOfYear: recurringRule.monthOfYear ?? null,
      startDate: recurringRule.startDate,
      endDate: recurringRule.endDate ?? null,
    };

    if (isPastStart) {
      const count = countOccurrencesUpTo(shape, new Date());
      return t('recurring.pastStartSummary', {
        count,
        from: formatAbsoluteDate(recurringRule.startDate, locale),
      });
    }

    // İlk kayıt: bugün başlıyorsa bugün (initial ödeme); gelecekse ilk occurrence.
    let firstISO: string | null = todayISODate;
    if (!startIsToday) {
      const dayBeforeStart = fromISODate(recurringRule.startDate);
      dayBeforeStart.setDate(dayBeforeStart.getDate() - 1);
      firstISO = nextOccurrenceDate(shape, dayBeforeStart);
    }
    if (!firstISO) return '';

    const first = formatAbsoluteDate(firstISO, locale);
    const next = nextOccurrenceDate(shape, fromISODate(firstISO));
    return next
      ? t('recurring.scheduleSummary', { first, next: formatAbsoluteDate(next, locale) })
      : t('recurring.scheduleSummaryNoNext', { first });
  }, [recurringRule, startIsToday, isPastStart, todayISODate, locale, t]);

  const onSubmit = async (values: QuickAddForm) => {
    // Çift dokunma koruması: offline'da buton `loading` ile kilitlenmediği için burada da
    // kesilmeli. Recurring tarafında idempotency anahtarı ikinci kaydı DB'de engeller;
    // bu guard düz işlemlerde de duplicate'i önler.
    if (submitting) return;
    setSubmitting(true);
    setFormError('');
    const note = values.note?.trim() ? values.note.trim() : null;
    const isRecurring = !!(values.recurring && values.recurringRule);
    const isInstallment = !isRecurring && useInstallments;

    // Tek yol: RPC (`create_recurring_rule_with_initial_transaction`) — kural + (koşullu)
    // ilk işlem atomik oluşur, ardından RPC catch-up'ı (process_recurring_rules) çağırır.
    // initialTransactionDate YALNIZCA başlangıç bugünse dolu: bugüne bir "ilk ödeme" yazılır
    // (kira senaryosu). Geçmiş/gelecek başlangıçta null → bugüne kayıt YAZILMAZ; occurrence'lar
    // yalnızca kuralın gerçek tetiklenme günlerinde (catch-up/scheduler) üretilir.
    // YALNIZCA recurring dalında kullanılır; düz işlemde recurringRule null olduğundan
    // `.startDate` okuması TypeError atardı → isRecurring ile kısa devre yaptırılır.
    const initialDate =
      isRecurring && values.recurringRule!.startDate === todayISODate ? todayISODate : null;

    const runRecurring = () =>
      // Abonelik oluşturma artık burada DEĞİL — "Yeni Abonelik Oluştur" butonu subscription-edit'e gider.
      createRecurringRule.mutateAsync({
        categoryId: values.categoryId,
        amount: values.amount,
        currency: values.currency,
        kind: values.kind,
        note,
        frequency: values.recurringRule!.frequency,
        dayOfWeek: values.recurringRule!.dayOfWeek ?? null,
        dayOfMonth: values.recurringRule!.dayOfMonth ?? null,
        monthOfYear: values.recurringRule!.monthOfYear ?? null,
        startDate: values.recurringRule!.startDate,
        endDate: values.recurringRule!.endDate ?? null,
        clientRequestId: (recurringRequestId.current ??= Crypto.randomUUID()),
        initialTransactionDate: initialDate,
        accountId: selectedAccount?.currency === values.currency ? selectedAccount.id : null,
      });
    const runInstallment = () =>
      createInstallmentPlan.mutateAsync({
        id: (installmentRequestId.current ??= Crypto.randomUUID()),
        accountId: effectiveAccount!.id,
        categoryId: values.categoryId,
        currency: values.currency,
        totalAmount: values.amount,
        installmentCount,
        purchaseDate: values.date,
        note,
      });
    const run = () =>
      isRecurring ? runRecurring() : isInstallment ? runInstallment() : runTransaction();
    const runTransaction = () =>
      createTransaction.mutateAsync({
        categoryId: values.categoryId,
        amount: values.amount,
        currency: values.currency,
        kind: values.kind,
        date: values.date,
        note,
        accountId: selectedAccount?.currency === values.currency ? selectedAccount.id : null,
      });

    // Çevrimdışı: mutation 'online' networkMode ile paused olur → mutateAsync resolve ETMEZ.
    // Bu yüzden await etme; optimistic update (createTransaction.onMutate) işlemi anında
    // gösterir, mutation kuyruğa düşer ve bağlantı gelince otomatik gönderilir. Modal hemen
    // kapanır. (Paused promise reddetmediği için catch tetiklenmez — sadece void'le.)
    if (!isOnline) {
      void run();
      // Kuyruğa alındı → bu gönderim tamamlandı sayılır; sonraki kayıt taze anahtar alsın.
      recurringRequestId.current = null;
      installmentRequestId.current = null;
      closeSheet();
      return;
    }

    try {
      await run();
      recurringRequestId.current = null;
      installmentRequestId.current = null;
      // Kısa onay ekranı → ardından router.back() + (düz işlemse) reklam (bkz. finishSuccess).
      const category = categories?.find((c) => c.id === values.categoryId);
      afterSuccess.current = { isRecurring };
      setSuccess({
        amount: values.amount,
        currency: values.currency,
        kind: values.kind,
        categoryName: category ? categoryLabel(category, t) : null,
      });
      // Onay ekranıyla aynı anda tek bir başarı titreşimi (görsel onay yine tek başına yeterli).
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility(t('quickAdd.saved', { defaultValue: 'Kaydedildi' }));
      successTimer.current = setTimeout(finishSuccess, SUCCESS_HOLD_MS);
    } catch {
      // Anahtar BİLEREK sıfırlanmaz: kullanıcı aynı kaydı yeniden denerse aynı idempotency
      // anahtarıyla gider ve DB'de ikinci bir rule oluşmaz.
      setFormError(
        values.recurring ? t('errors.recurring.createFailed') : t('errors.transaction.createFailed')
      );
      setSubmitting(false);
    }
  };

  const currency = watch('currency');
  const selectedAccount = activeAccounts.find((a) => a.id === accountId) ?? null;
  const fallbackAccount =
    activeAccounts.find((a) => a.isDefault && a.currency === currency) ?? null;
  // Hesap seçimi yalnızca birden fazla hesap varsa görünür (tek hesaplı kullanıcıda kalabalık yok).
  const showAccountRow = activeAccounts.length > 1;
  const effectiveAccount =
    (selectedAccount?.currency === currency ? selectedAccount : null) ?? fallbackAccount;
  // Cihaz içi kategori önerisi: kullanıcının geçmişi + kategori adları + küçük sözlük.
  // "Abonelikler" önerilmez (Hızlı Ekle'de abonelik akışını açar).
  const { data: history } = useTransactions();
  const categoryModel = useMemo(() => buildCategoryModel(history ?? []), [history]);
  // Kategori ızgarası sık kullanılanlarla başlar (son 200 işlem yeterli bir örnek).
  const categoryUsage = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tx of (history ?? []).slice(0, 200)) {
      if (tx.categoryId) counts[tx.categoryId] = (counts[tx.categoryId] ?? 0) + 1;
    }
    return counts;
  }, [history]);
  const suggestable = useMemo(
    () => (categories ?? []).filter((c) => c.name !== 'dashboard.categories.subscriptions'),
    [categories]
  );
  const suggestFor = (text: string, k: CategoryKind) =>
    suggestCategory(categoryModel, text, k, suggestable, (c) => categoryLabel(c, t));
  const note = watch('note');
  const categoryId = watch('categoryId');
  const suggestion = useMemo(
    () => (note?.trim() ? suggestFor(note, kind) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [note, kind, categoryModel, suggestable]
  );
  const suggestedCategory =
    suggestion && suggestion.categoryId !== categoryId
      ? suggestable.find((c) => c.id === suggestion.categoryId)
      : undefined;

  /** "dün 250 TL market" → formu ön doldurur. Bir şey tanındıysa true. */
  const applySmartEntry = (text: string): boolean => {
    const parsed = parseTransactionText(text, {
      locale: locale === 'tr' ? 'tr' : 'en',
      today: toISODate(new Date()),
      accounts: activeAccounts.map((a) => ({
        id: a.id,
        name: accountName(a, t),
        type: a.type,
        currency: a.currency,
      })),
    });
    const filled = applyParsed(parsed, text);
    if (parsed.subscription && parsed.kind !== 'income') offerSubscription(parsed);
    return filled || !!parsed.subscription;
  };

  // Yazarak giriş satırındaki, henüz ✓ ile uygulanmamış metin.
  const [smartText, setSmartText] = useState('');

  /**
   * Kaydet: yazarak giriş satırında uygulanmamış metin varsa önce o forma işlenir, sonra kaydedilir
   * (eskiden önce küçük ✓'ye, sonra ikinci kez Kaydet'e basmak gerekiyordu). Metin bir abonelik
   * önerisi açtıysa kayıt yapılmaz; kullanıcı öneriyi yanıtlar.
   */
  const onSavePress = () => {
    const pending = smartText.trim();
    if (pending) {
      const parsed = parseTransactionText(pending, {
        locale: locale === 'tr' ? 'tr' : 'en',
        today: toISODate(new Date()),
        accounts: activeAccounts.map((a) => ({
          id: a.id,
          name: accountName(a, t),
          type: a.type,
          currency: a.currency,
        })),
      });
      const filled = applyParsed(parsed, pending);
      setSmartText('');
      if (parsed.subscription && parsed.kind !== 'income') {
        offerSubscription(parsed);
        return;
      }
      if (!filled) return;
    }
    void handleSubmit(onSubmit)();
  };

  /**
   * "Netflix aboneliği 250 lira" gibi bir abonelik söylendi: Abonelikler kategorisi hızlı eklemede
   * seçilemez (abonelik ayrı düzenleyicide tutulur). Kullanıcıya sorulur: abonelik olarak ekle
   * (düzenleyici dolu açılır) ya da tek seferlik gider olarak burada kalsın.
   */
  const offerSubscription = (parsed: ParsedTransaction) => {
    const name = parsed.serviceName ?? '';
    const folded = foldText(name).replace(/[^a-z0-9]/g, '');
    const brand = folded
      ? SERVICE_ICONS.find(
          (s) =>
            s.type === 'brand' &&
            (folded.includes(foldText(s.label).replace(/[^a-z0-9]/g, '')) || folded.includes(s.key))
        )
      : undefined;
    appAlert(
      t('quickAdd.subOfferTitle'),
      t('quickAdd.subOfferBody', { name: name || t('quickAdd.subOfferThis') }),
      [
        { text: t('quickAdd.subOfferOnce'), style: 'cancel' },
        {
          text: t('quickAdd.subOfferAdd'),
          onPress: () =>
            router.switchTo({
              pathname: '/subscription-edit',
              params: {
                serviceName: name,
                iconKey: brand?.key ?? '',
                amount: parsed.amount ? String(parsed.amount) : '',
                currency: parsed.currency ?? getValues('currency') ?? '',
                startDate: parsed.date ?? '',
              },
            }),
        },
      ]
    );
  };

  /** Ayrıştırılmış alanları forma yazar (yazı, fiş ve ses ortak). Bir şey tanındıysa true. */
  const applyParsed = (parsed: ParsedTransaction, text: string): boolean => {
    let nextKind = getValues('kind');
    if (parsed.kind && parsed.kind !== nextKind) {
      nextKind = parsed.kind;
      setValue('kind', nextKind, { shouldValidate: true });
      setValue('categoryId', '', { shouldValidate: true });
    }
    if (parsed.amount) setValue('amount', parsed.amount, { shouldValidate: true });
    const account = parsed.accountId
      ? activeAccounts.find((a) => a.id === parsed.accountId)
      : undefined;
    if (account) {
      // Hesap para birimi işlemin para birimidir.
      setAccountId(account.id);
      setValue('currency', account.currency, { shouldValidate: true });
    } else if (parsed.currency) {
      setValue('currency', parsed.currency, { shouldValidate: true });
    }
    if (parsed.date && !getValues('recurring')) {
      setValue('date', parsed.date, { shouldValidate: true });
    }
    if (parsed.note) setValue('note', parsed.note, { shouldValidate: true });
    // Kategori seçilmemişse öneriyi doğrudan uygula; kullanıcı ızgaradan değiştirebilir.
    const picked = !getValues('categoryId') ? suggestFor(parsed.note || text, nextKind) : null;
    if (picked) setValue('categoryId', picked.categoryId, { shouldValidate: true });
    return !!(parsed.amount || parsed.date || parsed.kind || account || parsed.currency || picked);
  };

  // Fiş tarama: fotoğraf cihazda okunur (ML Kit / Vision), yalnızca form ön doldurulur.
  const [scanning, setScanning] = useState(false);
  const requireReceipt = useRequirePremium('capture.receiptOcr');
  const requireVoice = useRequirePremium('capture.voice');
  const runScan = async (source: ReceiptSource) => {
    setScanning(true);
    try {
      const res = await captureReceipt(source);
      if (res.status === 'cancelled') return;
      if (res.status !== 'ok') {
        const key =
          res.status === 'updateRequired'
            ? 'common.updateRequired'
            : `quickAdd.receipt_${res.status}`;
        appAlert(t('quickAdd.receiptTitle'), t(key));
        return;
      }
      const parsed = parseReceiptText(res.blocks, {
        locale: locale === 'tr' ? 'tr' : 'en',
        today: toISODate(new Date()),
      });
      applyParsed(parsed, parsed.note);
      if (!parsed.amount) appAlert(t('quickAdd.receiptTitle'), t('quickAdd.receipt_noAmount'));
      else if (parsed.amountUncertain) {
        // Toplam doğrulanamadı: kesinmiş gibi gösterme; kullanıcı fişle karşılaştırsın.
        appAlert(
          t('quickAdd.receiptTitle'),
          t('quickAdd.receipt_uncertain', {
            amount: formatCurrency(parsed.amount, parsed.currency ?? currency, locale),
          })
        );
      } else AccessibilityInfo.announceForAccessibility(t('quickAdd.receiptFilled'));
    } finally {
      setScanning(false);
    }
  };
  // Sesle ekleme: cihaz içi tanıma; metin "yazarak ekle" ayrıştırıcısından geçer.
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText] = useState<string | null>(null);
  useEffect(() => () => abortListening(), []);
  // Destek ekran açılırken bir kez sorulur (izin istenmez): hiçbir tanıyıcı yoksa mikrofon baştan
  // pasif görünür. Yalnız sunucu tanıması varsa mikrofon açıktır; ilk kullanımda onay istenir.
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const voiceNetworkConsent = useAppStore((s) => s.voiceNetworkConsent);
  const setVoiceNetworkConsent = useAppStore((s) => s.setVoiceNetworkConsent);
  useEffect(() => {
    let alive = true;
    void voiceSupported().then((ok) => {
      if (alive) setVoiceUnavailable(ok === false);
    });
    return () => {
      alive = false;
    };
  }, []);
  const lang = locale === 'tr' ? 'tr' : 'en';
  const toggleVoice = async (allowNetwork = voiceNetworkConsent) => {
    if (listening) {
      stopListening();
      return;
    }
    if (!requireVoice()) return;
    setListening(true);
    setLiveText('');
    try {
      const res = await listenOnce(lang, setLiveText, { allowNetwork });
      if (res.status === 'needsNetwork') {
        // Cihaz içi tanıma yok: ses Apple/Google'a gidecek; açık onay olmadan başlatılmaz.
        appAlert(
          t('quickAdd.voiceNetworkTitle'),
          t('quickAdd.voiceNetworkBody', { provider: Platform.OS === 'ios' ? 'Apple' : 'Google' }),
          [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('quickAdd.voiceNetworkContinue'),
              onPress: () => {
                setVoiceNetworkConsent(true);
                void toggleVoice(true);
              },
            },
          ]
        );
      } else if (res.status === 'ok' && res.text) {
        if (applySmartEntry(res.text)) {
          AccessibilityInfo.announceForAccessibility(t('quickAdd.voiceFilled'));
        } else {
          appAlert(t('quickAdd.voice'), t('quickAdd.voiceNothing', { text: res.text }));
        }
      } else if (res.status === 'noModel' && Platform.OS === 'android') {
        appAlert(t('quickAdd.voice'), t('quickAdd.voice_noModel'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('quickAdd.voiceDownload'), onPress: () => void downloadVoiceModel(lang) },
        ]);
      } else if (res.status !== 'cancelled' && res.status !== 'ok') {
        const key =
          res.status === 'updateRequired'
            ? 'common.updateRequired'
            : res.status === 'unsupported' || res.status === 'noModel'
              ? Platform.OS === 'ios'
                ? 'quickAdd.voice_unsupported_ios'
                : 'quickAdd.voice_unsupported'
              : `quickAdd.voice_${res.status}`;
        appAlert(t('quickAdd.voice'), t(key));
      }
    } finally {
      setListening(false);
      setLiveText(null);
    }
  };

  const scanReceipt = () =>
    requireReceipt() &&
    appAlert(t('quickAdd.receiptTitle'), t('quickAdd.receiptBody'), [
      { text: t('quickAdd.receiptCamera'), onPress: () => void runScan('camera') },
      { text: t('quickAdd.receiptLibrary'), onPress: () => void runScan('library') },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  // Taksit: yalnızca kredi kartından tek seferlik gider.
  const canInstall = kind === 'expense' && !recurring && effectiveAccount?.type === 'credit_card';
  const useInstallments = canInstall && installmentCount >= 2;
  const installmentAmount = watch('amount');
  const installmentSummary = useInstallments
    ? t('installments.quickSummary', {
        count: installmentCount,
        amount: formatCurrency(
          fromCents(splitInstallments(toCents(installmentAmount || 0), installmentCount)[1] ?? 0),
          currency,
          locale
        ),
      })
    : '';
  // Kaydet devre dışıyken nedeni (yalnızca belirgin olanlar: tutar / kategori eksik).
  const saveHint = !(installmentAmount > 0)
    ? t('common.saveHint.amount')
    : !categoryId
      ? t('common.saveHint.category')
      : undefined;

  return (
    <View style={styles.flex}>
      <SheetScreen
        title={t('quickAdd.title')}
        onClose={closeSheet}
        footer={
          <>
            {formError ? <ErrorText style={styles.centered}>{formError}</ErrorText> : null}
            <SubmitButton
              label={t('quickAdd.submit')}
              loading={
                isOnline &&
                (createTransaction.isPending ||
                  createRecurringRule.isPending ||
                  createInstallmentPlan.isPending)
              }
              disabled={(!isValid && !smartText.trim()) || submitting}
              disabledHint={submitting ? undefined : saveHint}
              onPress={onSavePress}
            />
            {!isOnline ? (
              <Text variant="bodyMd" color="onSurfaceVariant" style={[styles.centered, styles.footNote]}>
                {t('common.offlineSavedSyncLater')}
              </Text>
            ) : null}
          </>
        }
      >
        <Controller
          control={control}
          name="kind"
          render={({ field: { value, onChange } }) => (
            <KindToggle
              value={value}
              onChange={(next) => {
                onChange(next);
                // kind değişince kategori seçimi sıfırlanır (liste kind'a göre filtreli)
                setValue('categoryId', '', { shouldValidate: true });
              }}
              onTransferPress={
                activeAccounts.length >= 2
                  ? () => {
                      router.switchTo('/transfer-edit');
                    }
                  : undefined
              }
            />
          )}
        />

        <SmartEntryRow
          value={smartText}
          onChangeValue={setSmartText}
          onApply={applySmartEntry}
          onScan={scanReceipt}
          scanning={scanning}
          onVoice={() => void toggleVoice()}
          voiceUnavailable={voiceUnavailable}
          listening={listening}
          liveText={liveText}
        />

        {/* Büyük ortalanmış tutar + para birimi hapı (maket: işaretsiz, soluk sembol ve ondalık). */}
        <View style={styles.amountBlock}>
          <Controller
            control={control}
            name="amount"
            render={({ field: { value, onChange } }) => (
              <AmountInput
                value={value}
                onChange={onChange}
                currency={currency}
                locale={locale}
                size={60}
              />
            )}
          />

          {/* Kompakt para birimi seçici — tutarın hemen altında; varsayılan ana para birimi. */}
          <CurrencyChip
            value={currency}
            label={t('quickAdd.currency')}
            onPress={() => setShowCurrencyPicker(true)}
          />
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="labelMd" accessibilityRole="header">
              {t('quickAdd.category')}
            </Text>
            {suggestedCategory ? (
              <Chip
                tone="filled"
                icon="zap"
                label={t('quickAdd.suggested', { name: categoryLabel(suggestedCategory, t) })}
                onPress={() =>
                  setValue('categoryId', suggestedCategory.id, { shouldValidate: true })
                }
              />
            ) : null}
          </View>
          {categoriesLoading || !categories ? (
            <View style={styles.loading}>
              <Spinner />
            </View>
          ) : (
            <Controller
              control={control}
              name="categoryId"
              render={({ field: { value, onChange } }) => (
                <CategoryPicker
                  categories={categories}
                  kind={kind}
                  value={value}
                  onChange={onChange}
                  onAddPress={() => setShowCategoryModal(true)}
                  onEditPress={setEditingCategory}
                  limit={8}
                  usage={categoryUsage}
                  onSubscriptionPress={() => {
                    // "Abonelikler" kategorisi → Quick Add'i kapat, subscription-edit'i aç.
                    router.switchTo('/subscription-edit');
                  }}
                />
              )}
            />
          )}
        </View>

        {/* Tarih / Not / Tekrarla: #F2F3F5 grup, 18pt soluk ikonlar, ikon hizasından ayırıcı. */}
        <PaperGroup>
          {/* Recurring ON iken "Tarih" gizlenir; yerine config'in "Başlangıç"ı geçer. */}
          {!recurring ? (
            <Controller
              control={control}
              name="date"
              render={({ field: { value, onChange } }) => (
                <DateRow grouped value={value} onChange={onChange} locale={locale} />
              )}
            />
          ) : null}
          {showAccountRow ? (
            <AccountRow
              accounts={activeAccounts}
              value={selectedAccount?.currency === currency ? accountId : null}
              fallback={fallbackAccount}
              onChange={(a) => {
                setAccountId(a.id);
                // Hesap para birimi işlemin para birimidir (DB de bunu zorunlu kılar).
                setValue('currency', a.currency, { shouldValidate: true });
              }}
            />
          ) : null}
          {canInstall ? (
            <InstallmentCountRow value={installmentCount} onChange={setInstallmentCount} />
          ) : null}
          <Controller
            control={control}
            name="note"
            render={({ field: { value, onChange } }) => (
              <NoteInput inline value={value ?? ''} onChange={onChange} />
            )}
          />
          <Controller
            control={control}
            name="recurring"
            render={({ field: { value, onChange } }) => (
              <RecurringToggle
                grouped
                value={!!value}
                onChange={(next) => {
                  onChange(next);
                  // Açılırken makul varsayılan kural (transaction tarihinden); kapanırken temizle.
                  setValue('recurringRule', next ? defaultRecurringRule(watch('date')) : null, {
                    shouldValidate: true,
                  });
                }}
              />
            )}
          />
        </PaperGroup>

        {installmentSummary ? <ScheduleSummary text={installmentSummary} /> : null}

        {recurring && recurringRule ? (
          <>
            <RecurringConfig
              value={recurringRule}
              onChange={(next) => setValue('recurringRule', next, { shouldValidate: true })}
              locale={locale}
            />
            {/* Kullanıcının asıl sorusunu cevaplar: ilk kayıt ne zaman, sonraki ne zaman. */}
            {scheduleSummary ? <ScheduleSummary text={scheduleSummary} /> : null}
          </>
        ) : null}
      </SheetScreen>

      <CategoryEditModal
        visible={showCategoryModal}
        kind={kind}
        onClose={() => setShowCategoryModal(false)}
        onCreated={(category) => {
          setShowCategoryModal(false);
          setValue('categoryId', category.id, { shouldValidate: true });
        }}
      />

      {editingCategory ? (
        <CategoryEditModal
          visible
          kind={editingCategory.kind}
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
          onUpdated={() => setEditingCategory(null)}
          onDeleted={() => {
            if (getValues('categoryId') === editingCategory.id) {
              setValue('categoryId', '', { shouldValidate: true });
            }
            setEditingCategory(null);
          }}
        />
      ) : null}

      {/* Para birimi seçimi: uygulamanın ortak aranabilir seçicisi. */}
      <CurrencyPicker
        visible={showCurrencyPicker}
        title={t('quickAdd.currency')}
        value={currency}
        onSelect={(next) => setValue('currency', next, { shouldValidate: true })}
        onClose={() => setShowCurrencyPicker(false)}
      />

      {success ? <SuccessOverlay info={success} locale={locale} onPress={finishSuccess} /> : null}
    </View>
  );
}

/** #F2F3F5 satır grubu (r18); satırlar arası ince çizgi ikon hizasından (16 + 18 + 12) başlar. */
/**
 * Tekrar / taksit özeti ("İlk kayıt … · sonraki tekrar …", taksit tutarı): açıklama değil, girilen
 * değerlerden hesaplanan veri; bu yüzden görünür kalır. Nötr kâğıt kutu, süs ikonu yok (lime yalnız
 * seçim ve ana eylem için).
 */
function ScheduleSummary({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.summary, { backgroundColor: colors.background }]} accessibilityLiveRegion="polite">
      <Text variant="bodyMd" color="onSurface" style={styles.summaryText}>
        {text}
      </Text>
    </View>
  );
}

/**
 * Kaydedildi onayı (QuickAddSuccess): tam sheet lime zemin, mürekkep daire içinde lime tik,
 * işaretli tutar ve "<Kategori> harcaması kaydedildi"; ekran kendiliğinden kapanır.
 * Hareket azaltılmışsa ölçek animasyonu yok, yalnızca belirir. Dokunma bekleme süresini kısaltır
 * (aynı kapanış adımlarını hemen çalıştırır).
 */
/** Onay işareti: hiçlikten değil %90'dan gelir, kısa bir taşmayla yerine oturur (nadir an). */
const CHECK_POP = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  60: { opacity: 1, transform: [{ scale: 1.06 }] },
  100: { opacity: 1, transform: [{ scale: 1 }] },
}).duration(380);

function SuccessOverlay({ info, locale, onPress }: { info: SuccessInfo; locale: Locale; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const savedLabel = t('quickAdd.saved', { defaultValue: 'Kaydedildi' });
  const message = info.categoryName
    ? info.kind === 'expense'
      ? t('quickAdd.savedExpenseNamed', {
          name: info.categoryName,
          defaultValue: '{{name}} harcaması kaydedildi',
        })
      : t('quickAdd.savedIncomeNamed', { name: info.categoryName, defaultValue: '{{name}} geliri kaydedildi' })
    : savedLabel;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(150)}
      style={[StyleSheet.absoluteFill, styles.successRoot, { backgroundColor: colors.accent }]}
      accessibilityViewIsModal
    >
      <Pressable
        style={styles.successContent}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={message}
      >
        <Animated.View
          entering={reduceMotion ? undefined : CHECK_POP}
          style={[styles.successCircle, { backgroundColor: colors.onAccent }]}
        >
          <Icon name="check" size={40} color={colors.accent} strokeWidth={3} />
        </Animated.View>
        <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(90).duration(260)}>
        <AmountText
          amount={info.kind === 'expense' ? -info.amount : info.amount}
          signed
          currency={info.currency}
          locale={locale}
          size={48}
          color={colors.onAccent}
          dimColor={colors.onPrimaryFixedVariant}
          style={styles.successAmount}
        />
        </Animated.View>
        <Animated.View entering={reduceMotion ? undefined : FadeIn.delay(160).duration(240)}>
          <Text variant="bodyLg" style={[styles.successLabel, { color: colors.onPrimaryFixedVariant }]}>
            {message}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footNote: {
    fontSize: 13,
    lineHeight: 18,
  },
  // 60pt tutarın satır yüksekliği üstte ~13pt boşluk bırakır; -8 ile giriş satırı→tutar ve
  // para birimi→"Kategori" aralıkları gözle eşitlenir (~28pt).
  amountBlock: {
    alignItems: 'center',
    gap: spacing.md,
    marginTop: -8,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 32,
  },
  loading: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  centered: {
    textAlign: 'center',
  },
  summary: {
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
  },
  summaryText: {
    fontSize: 14,
    lineHeight: 20,
  },
  successRoot: {
    zIndex: 10,
  },
  successContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg + 2,
    paddingHorizontal: spacing.xl,
  },
  successCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successAmount: {
    textAlign: 'center',
  },
  successLabel: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 16,
    textAlign: 'center',
  },
});
