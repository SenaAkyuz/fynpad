import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import i18n from '@/locales/i18n';
import { formatCurrency, fromISODate, toISODate } from '@/lib/format';
import { fromCents } from '@/lib/money';
import { plannedItemKey, plannedItemsBetween, type PlannedItem } from '@/lib/planning';
import type { Debt, DebtPayment } from '@/types/debt';
import type { Account } from '@/types/account';
import type { Locale, RecurringRule } from '@/types';

/**
 * Paket 2 — ödeme ve özet hatırlatıcıları (yerel bildirim). ID'ler KULLANICIYA ÖZEL:
 * `fynpad.plan.<userId>.…` → çıkışta `cancelUserNotifications` (ownerUserId) ile temizlenir,
 * başka hesabın zamanlamalarına dokunulmaz. Abonelik yenileme hatırlatmaları ayrı modülde
 * (lib/notifications) kalır; burada abonelikler tekrar zamanlanmaz.
 */

export type PlanningReminderPrefs = {
  /** Tekrarlayan giderler (fatura vb.), 1 gün önce. */
  payments: boolean;
  /** Kredi kartı son ödeme günü, 1 gün önce. */
  cardDue: boolean;
  /** Haftalık (pazartesi) ve aylık (ayın 1'i) özet. */
  summaries: boolean;
};

export const DEFAULT_PLANNING_PREFS: PlanningReminderPrefs = {
  payments: false,
  cardDue: false,
  summaries: false,
};

const PREFIX = 'fynpad.plan.';
const prefixFor = (userId: string) => `${PREFIX}${userId}.`;
const CHANNEL_ID = 'planning-reminders';
const REMIND_HOUR = 9;
const SUMMARY_HOUR = 9;
const SUMMARY_MINUTE = 30;
/** Ne kadar ileriye zamanlanır; her açılışta yeniden kurulur. */
const HORIZON_DAYS = 45;
/**
 * iOS en fazla 64 bekleyen yerel bildirim tutar. Abonelik (abonelik başına 3) ve günlük
 * hatırlatmalara yer bırakmak için ödeme hatırlatmaları en yakın 20 ile sınırlı.
 */
const MAX_PAYMENT_REMINDERS = 20;

/** Zamanlanacak ödeme hatırlatmaları (saf; test edilebilir). */
export function paymentReminderPlan(params: {
  prefs: PlanningReminderPrefs;
  rules: readonly RecurringRule[];
  accounts: readonly Account[];
  cardDebtCents: ReadonlyMap<string, number>;
  /** Ekstreli kartta son ödeme tutarı (0019). */
  cardDueAmount?: (account: Account, dueISO: string) => number;
  /** Borç/alacak vadeleri "ödemeler" tercihine bağlı (0019). Taksitler kart son ödemesiyle ödenir. */
  debts?: readonly Debt[];
  payments?: readonly DebtPayment[];
  now?: Date;
}): { item: PlannedItem; fireAt: Date }[] {
  const now = params.now ?? new Date();
  const toISO = toISODate(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + HORIZON_DAYS)
  );
  const items = plannedItemsBetween({
    // Abonelikler kendi modülünde hatırlatılıyor → burada yalnızca abonelik olmayan giderler.
    rules: params.prefs.payments
      ? params.rules.filter((r) => r.kind === 'expense' && !r.isSubscription)
      : [],
    accounts: params.prefs.cardDue ? params.accounts : [],
    cardDebtCents: params.cardDebtCents,
    cardDueAmount: params.cardDueAmount,
    debts: params.prefs.payments ? params.debts : [],
    payments: params.payments,
    fromISO: toISODate(now),
    toISO,
  });
  const out: { item: PlannedItem; fireAt: Date }[] = [];
  for (const item of items) {
    const d = fromISODate(item.date);
    const fireAt = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, REMIND_HOUR, 0, 0);
    if (fireAt.getTime() <= now.getTime()) continue;
    out.push({ item, fireAt });
    if (out.length >= MAX_PAYMENT_REMINDERS) break;
  }
  return out;
}

async function cancelPlanningReminders(userId: string): Promise<void> {
  const prefix = prefixFor(userId);
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(prefix))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: i18n.t('notifications.planningChannel'),
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

function paymentTitle(item: PlannedItem, categoryName: (id: string) => string | undefined) {
  if (item.type === 'card_due') {
    const name =
      item.account.name === 'accounts.defaultName' ? i18n.t(item.account.name) : item.account.name;
    return i18n.t('notifications.cardDueTitle', { name });
  }
  if (item.type === 'debt_due') {
    return i18n.t(
      item.debt.direction === 'lent' ? 'notifications.debtDueLentTitle' : 'notifications.debtDueBorrowedTitle',
      { name: item.debt.personName }
    );
  }
  if (item.type === 'installment') {
    return i18n.t('notifications.paymentTitle', {
      name: item.plan.note || categoryName(item.plan.categoryId) || i18n.t('installments.title'),
    });
  }
  const r = item.rule;
  const label = r.note || categoryName(r.categoryId) || i18n.t('planning.recurring');
  return i18n.t('notifications.paymentTitle', { name: label });
}

/**
 * Idempotent: kullanıcının planlama bildirimlerini iptal edip tercihlere göre yeniden kurar.
 * İzin yoksa yalnızca temizler. Hata uygulama akışını bozmaz.
 */
export async function syncPlanningReminders(params: {
  userId: string;
  prefs: PlanningReminderPrefs;
  rules: readonly RecurringRule[];
  accounts: readonly Account[];
  cardDebtCents: ReadonlyMap<string, number>;
  cardDueAmount?: (account: Account, dueISO: string) => number;
  debts?: readonly Debt[];
  payments?: readonly DebtPayment[];
  locale: Locale;
  categoryName: (id: string) => string | undefined;
}): Promise<void> {
  try {
    await cancelPlanningReminders(params.userId);
    const { prefs } = params;
    if (!prefs.payments && !prefs.cardDue && !prefs.summaries) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await ensureChannel();
    const prefix = prefixFor(params.userId);

    for (const { item, fireAt } of paymentReminderPlan(params)) {
      const amount =
        item.amountCents > 0
          ? formatCurrency(fromCents(item.amountCents), item.currency, params.locale)
          : null;
      await Notifications.scheduleNotificationAsync({
        identifier: `${prefix}${plannedItemKey(item)}.${item.date}`,
        content: {
          title: paymentTitle(item, params.categoryName),
          body: amount
            ? i18n.t('notifications.paymentBodyAmount', { amount })
            : i18n.t('notifications.paymentBody'),
          data: { type: 'planning_payment', ownerUserId: params.userId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: fireAt,
          channelId: CHANNEL_ID,
        },
      });
    }

    if (prefs.summaries) {
      // Bildirimde tutar YOK (zamanlandığı andaki rakam bayatlar); ekran açılınca hesaplanır.
      await Notifications.scheduleNotificationAsync({
        identifier: `${prefix}summary.week`,
        content: {
          title: i18n.t('notifications.weeklySummaryTitle'),
          body: i18n.t('notifications.weeklySummaryBody'),
          data: { type: 'planning_summary', period: 'week', ownerUserId: params.userId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 2, // 1 = pazar → 2 = pazartesi
          hour: SUMMARY_HOUR,
          minute: SUMMARY_MINUTE,
          channelId: CHANNEL_ID,
        },
      });
      await Notifications.scheduleNotificationAsync({
        identifier: `${prefix}summary.month`,
        content: {
          title: i18n.t('notifications.monthlySummaryTitle'),
          body: i18n.t('notifications.monthlySummaryBody'),
          data: { type: 'planning_summary', period: 'month', ownerUserId: params.userId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: 1,
          hour: SUMMARY_HOUR,
          minute: SUMMARY_MINUTE,
          channelId: CHANNEL_ID,
        },
      });
    }
  } catch (e) {
    if (__DEV__) console.warn('[MoneyPad/planning] reminder sync failed:', e);
  }
}
