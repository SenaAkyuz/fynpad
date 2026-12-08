import { create } from 'zustand';

import { DEFAULT_PLANNING_PREFS, type PlanningReminderPrefs } from '@/lib/planningNotifications';
import { secureStorage, storage } from '@/lib/storage';

/**
 * Planlama hatırlatıcı tercihleri. KULLANICIYA ÖZEL anahtar (`reminders.planning.<userId>`):
 * global blob'da tutulursa hesaplar arası sızardı (günlük hatırlatmayla aynı yaklaşım).
 */
const keyFor = (userId: string) => `reminders.planning.${userId}`;

function parse(raw: string | null): PlanningReminderPrefs {
  if (!raw) return DEFAULT_PLANNING_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<PlanningReminderPrefs>;
    return {
      payments: v.payments === true,
      cardDue: v.cardDue === true,
      summaries: v.summaries === true,
    };
  } catch {
    return DEFAULT_PLANNING_PREFS;
  }
}

type State = {
  userId: string | null;
  prefs: PlanningReminderPrefs;
  hydrate: (userId: string | null) => Promise<void>;
  /** Yazılamazsa görünen değeri geri alır ve false döner. */
  setPref: (key: keyof PlanningReminderPrefs, value: boolean) => Promise<boolean>;
};

export const usePlanningPrefsStore = create<State>()((set, get) => ({
  userId: null,
  prefs: DEFAULT_PLANNING_PREFS,
  hydrate: async (userId) => {
    if (!userId) {
      set({ userId: null, prefs: DEFAULT_PLANNING_PREFS });
      return;
    }
    const raw = await storage.getItem(keyFor(userId));
    set({ userId, prefs: parse(raw) });
  },
  setPref: async (key, value) => {
    const { userId, prefs: previous } = get();
    const next = { ...previous, [key]: value };
    set({ prefs: next });
    if (!userId) return true;
    try {
      await secureStorage.setItem(keyFor(userId), JSON.stringify(next));
      return true;
    } catch {
      set({ prefs: previous });
      return false;
    }
  },
}));
