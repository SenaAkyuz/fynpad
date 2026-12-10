import { create } from 'zustand';

import {
  getNextPeriod,
  getPreviousPeriod,
  getTodayPeriod,
  isCurrentPeriod,
  makeCustomPeriod,
} from '@/lib/period';
import type { PeriodFilter, PeriodType } from '@/types/period';

/**
 * Dashboard + Analytics ortak dönem filtresi (takvim-bazlı, 'week' YOK). Dönem her iki
 * ekranda tutarlı kalsın diye paylaşılan store'da tutulur.
 */
interface PeriodStore {
  filter: PeriodFilter;
  /**
   * Filtre "içinde bulunulan dönemi" mi izliyor? (varsayılan, tip değişimi, "bugüne dön" veya
   * gezinmeyle bugünün dönemine gelinmesi.) true iken gün/ay/yıl dönünce filtre otomatik
   * kaydırılır — aksi halde gece yarısını/ay sonunu arka planda geçiren uygulama açıldığında
   * dünün/geçen ayın verisini "güncel" dönem sanılarak gösteriyordu.
   */
  followsToday: boolean;
  setType: (type: Exclude<PeriodType, 'custom'>) => void;
  setCustomRange: (start: string, end: string) => void;
  /** Hazır bir (gün/ay/yıl) dönemi seç; ör. Analiz'in yerel dönemi üzerinden gezinme. */
  setFilter: (filter: PeriodFilter) => void;
  goPrevious: () => void;
  goNext: () => void;
  goToday: () => void;
  /** Uygulama ön plana gelince çağrılır: bugünü izleyen filtre eskidiyse bugünün dönemine taşır. */
  syncToToday: (today?: Date) => void;
}

const followsAfterNav = (filter: PeriodFilter): boolean =>
  filter.type !== 'custom' && isCurrentPeriod(filter);

export const usePeriodStore = create<PeriodStore>((set, get) => ({
  filter: getTodayPeriod('month'), // Varsayılan: içinde bulunulan ay
  followsToday: true,
  setType: (type) => set({ filter: getTodayPeriod(type), followsToday: true }),
  setCustomRange: (start, end) =>
    set({ filter: makeCustomPeriod(start, end), followsToday: false }),
  setFilter: (filter) => set({ filter, followsToday: followsAfterNav(filter) }),
  goPrevious: () => {
    const filter = getPreviousPeriod(get().filter);
    set({ filter, followsToday: followsAfterNav(filter) });
  },
  goNext: () => {
    const filter = getNextPeriod(get().filter);
    set({ filter, followsToday: followsAfterNav(filter) });
  },
  goToday: () => {
    const current = get().filter;
    set({
      filter: getTodayPeriod(current.type === 'custom' ? 'month' : current.type),
      followsToday: true,
    });
  },
  syncToToday: (today = new Date()) => {
    const { filter, followsToday } = get();
    if (!followsToday || filter.type === 'custom' || isCurrentPeriod(filter, today)) {
      return;
    }
    set({ filter: getTodayPeriod(filter.type, today) });
  },
}));
