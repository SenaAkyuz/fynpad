import { toISODate } from '@/lib/format';
import type { Locale } from '@/types';

/** Haftanın ilk günü: TR pazartesi, EN pazar (Finansal takvim ekranıyla aynı kural). */
export function weekStartsMonday(locale: Locale): boolean {
  return locale === 'tr';
}

/** Dar gün başlıkları ("P S Ç P C C P" / "S M T W T F S"), hafta başına göre sıralı. */
export function weekdayLabels(locale: Locale): string[] {
  const fmt = new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-US', { weekday: 'narrow' });
  // 2023-01-01 pazar; pazartesi başlangıcı için 1 kaydır.
  const start = weekStartsMonday(locale) ? 2 : 1;
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, start + i)));
}

/**
 * Ay ızgarası: baştaki boşluklar (null) + ayın günleri (YYYY-MM-DD), 7'nin katına tamamlanır.
 * `month` ayın herhangi bir günü olabilir.
 */
export function monthCells(month: Date, locale: Locale): (string | null)[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstWeekday = first.getDay(); // 0 pazar
  const lead = weekStartsMonday(locale) ? (firstWeekday + 6) % 7 : firstWeekday;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const out: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d += 1) {
    out.push(toISODate(new Date(first.getFullYear(), first.getMonth(), d)));
  }
  while (out.length % 7) out.push(null);
  return out;
}

/** Gün seçilebilir mi (min/max dahil, YYYY-MM-DD karşılaştırması). */
export function isDayEnabled(iso: string, min?: string, max?: string): boolean {
  if (min && iso < min) return false;
  if (max && iso > max) return false;
  return true;
}

/** 'YYYY-MM' ay anahtarı. */
export function monthKeyOf(d: Date): string {
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1)).slice(0, 7);
}
