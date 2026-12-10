import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { accountsKey, importBatchesKey } from '@/hooks/queryKeys';
import { transactionsKey } from '@/hooks/useTransactions';
import { importTransactions, listImportBatches, undoImport } from '@/lib/imports';
import { useAuthStore } from '@/stores/useAuthStore';

/** Geri alınabilir içe aktarmalar; `null` → sunucu henüz 0020'ye sahip değil. */
export function useImportBatches() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: [...importBatchesKey, userId],
    queryFn: listImportBatches,
    enabled: !!userId,
  });
}

function useInvalidateImported() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: importBatchesKey });
    void qc.invalidateQueries({ queryKey: transactionsKey });
    void qc.invalidateQueries({ queryKey: accountsKey });
  };
}

/**
 * İçe aktarma çevrimiçi ve tek seferde yapılır (çevrimdışı kuyruğa alınmaz): sonuç (eklenen /
 * atlanan) kullanıcıya hemen gösterilir. Aynı parti kimliğiyle yeniden deneme çift kayıt üretmez.
 */
export function useImportTransactions() {
  const invalidate = useInvalidateImported();
  return useMutation({ mutationFn: importTransactions, onSettled: invalidate });
}

export function useUndoImport() {
  const invalidate = useInvalidateImported();
  return useMutation({ mutationFn: undoImport, onSettled: invalidate });
}
