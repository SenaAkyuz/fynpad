import { useQuery } from '@tanstack/react-query';

import { fetchEcbRates } from '@/lib/fx';

const HOUR = 3_600_000;

/**
 * ECB kurları (Frankfurter v2). Önbellek cihazda kalıcıdır (persist edilen React Query): çevrimdışı
 * son kur ve tarihi kullanılır. Yalnızca birden fazla para birimi olduğunda istenir (`enabled`).
 */
export function useFxRates(enabled = true) {
  return useQuery({
    queryKey: ['fx', 'ecb'],
    queryFn: fetchEcbRates,
    enabled,
    staleTime: 6 * HOUR,
    gcTime: 7 * 24 * HOUR,
    retry: 1,
  });
}
