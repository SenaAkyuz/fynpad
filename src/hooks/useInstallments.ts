import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { installmentPlansKey } from '@/hooks/queryKeys';
import { useOwnedMutation } from '@/hooks/useOwnedMutation';
import { transactionsKey } from '@/hooks/useTransactions';
import {
  cancelInstallmentPlan,
  closeInstallmentPlan,
  listInstallmentPlans,
  refundInstallmentPlan,
  type InstallmentPlanInput,
} from '@/lib/installments';
import { createInstallmentPlanOwned, type CreateInstallmentPlanVars } from '@/lib/ownedMutations';
import { useAuthStore } from '@/stores/useAuthStore';
import type { InstallmentPlan } from '@/types/installment';

function scope(userId: string | undefined) {
  return [...installmentPlansKey, userId] as const;
}

/** Kullanıcının taksit planları (0019 yoksa boş). */
export function useInstallmentPlans() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: scope(userId),
    queryFn: listInstallmentPlans,
    enabled: !!userId,
  });
}

/**
 * Taksitli alışveriş. Çevrimdışı kuyruğa girer (istemci UUID'si → tekrar gönderim tek plan);
 * 1. taksit işlemini sunucu yazar, bu yüzden işlem listesi başarıdan sonra yenilenir.
 */
export function useCreateInstallmentPlan() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const key = scope(userId);
  return useOwnedMutation(
    (input: InstallmentPlanInput, ownerUserId): CreateInstallmentPlanVars => ({
      ...input,
      ownerUserId,
    }),
    {
      mutationKey: ['createInstallmentPlan'],
      mutationFn: createInstallmentPlanOwned,
      onMutate: async (input: CreateInstallmentPlanVars) => {
        await qc.cancelQueries({ queryKey: key });
        const previous = qc.getQueryData<InstallmentPlan[]>(key);
        const now = new Date().toISOString();
        const optimistic: InstallmentPlan = {
          id: input.id,
          userId: input.ownerUserId,
          accountId: input.accountId,
          categoryId: input.categoryId,
          currency: input.currency,
          totalAmount: input.totalAmount,
          installmentCount: input.installmentCount,
          purchaseDate: input.purchaseDate,
          note: input.note?.trim() || null,
          status: 'active',
          generatedCount: 0,
          postedAmount: 0,
          refundedAmount: 0,
          endedOn: null,
          createdAt: now,
          updatedAt: now,
        };
        qc.setQueryData<InstallmentPlan[]>(key, (old) =>
          (old ?? []).some((p) => p.id === input.id) ? (old ?? []) : [optimistic, ...(old ?? [])]
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.previous),
      onSettled: () => {
        void qc.invalidateQueries({ queryKey: installmentPlansKey });
        void qc.invalidateQueries({ queryKey: transactionsKey });
      },
    }
  );
}

type PlanAction =
  | { kind: 'close'; id: string }
  | { kind: 'cancel'; id: string }
  | { kind: 'refund'; id: string; amount: number; expectedRefunded: number };

/**
 * Erken kapatma / iptal / kısmi iade — sunucuda atomik RPC. Çevrimdışıyken kuyruğa alınmaz
 * (networkMode 'always' → hemen hata), kullanıcı sonucu anında görür.
 */
export function useInstallmentPlanAction() {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (a: PlanAction) =>
      a.kind === 'close'
        ? closeInstallmentPlan(a.id)
        : a.kind === 'cancel'
          ? cancelInstallmentPlan(a.id)
          : refundInstallmentPlan(a.id, a.amount, a.expectedRefunded),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: installmentPlansKey });
      void qc.invalidateQueries({ queryKey: transactionsKey });
    },
  });
}
