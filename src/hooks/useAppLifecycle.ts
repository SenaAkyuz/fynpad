import { useEffect } from 'react';
import { AppState } from 'react-native';

import { isFullScreenAdActive } from '@/lib/fullScreenAd';
import { queryClient } from '@/lib/queryClient';
import { processRecurringRules } from '@/lib/recurring';
import { transactionsKey } from '@/hooks/useTransactions';
import { useAuthStore } from '@/stores/useAuthStore';
import { useLockStore } from '@/stores/useLockStore';
import { usePeriodStore } from '@/stores/usePeriodStore';

/**
 * Foreground recurring-RPC için in-flight koruması: aynı anda birden fazla
 * `active` event'i (örn. native date picker / modal dönüşü) çift RPC tetiklemesin.
 * DB tarafındaki partial unique index + ON CONFLICT zaten yapısal garanti; bu sadece
 * gereksiz eşzamanlı çağrıyı önler.
 */
let isProcessingRecurring = false;

/**
 * Uygulama yaşam döngüsü:
 *  - background/inactive: kilit açık + oturum varsa hemen kilitler (finansal app standardı).
 *  - active (foreground): oturum varsa tekrarlayan işlemleri tetikler (pg_cron'a ek olarak
 *    offline-tolerant catch-up — RPC idempotent olduğundan çift üretim olmaz). Sessiz başarısızlık.
 */
export function useAppLifecycle(): void {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        // Tam ekran reklam (interstitial/rewarded/app open) ayrı bir Activity açar ve AppState'i
        // 'background'a düşürür. Bu kullanıcının uygulamadan ÇIKMASI değil → reklamın ardından
        // gereksiz PIN/biyometrik istenmesin.
        if (isFullScreenAdActive()) {
          return;
        }
        const { lockEnabled, lock } = useLockStore.getState();
        const session = useAuthStore.getState().session;
        if (lockEnabled && session) {
          lock();
        }
        return;
      }

      if (state === 'active') {
        // Gece yarısı / ay sonu arka planda geçtiyse "bu ay" filtresini bugüne taşı.
        usePeriodStore.getState().syncToToday();
        const { session, initialized } = useAuthStore.getState();
        if (session && initialized && !isProcessingRecurring) {
          isProcessingRecurring = true;
          processRecurringRules()
            .then((created) => {
              if (created > 0) {
                void queryClient.invalidateQueries({ queryKey: transactionsKey });
              }
            })
            .catch(() => {
              /* sessiz — bir sonraki foreground / cron tekrar dener */
            })
            .finally(() => {
              isProcessingRecurring = false;
            });
        }
      }
    });
    return () => sub.remove();
  }, []);
}
