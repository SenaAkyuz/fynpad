import { useQuery, useQueryClient } from '@tanstack/react-query';

import { debtPaymentsKey, debtsKey } from '@/hooks/queryKeys';
import { ownedById, useOwnedMutation } from '@/hooks/useOwnedMutation';
import {
  listDebtPayments,
  listDebts,
  type DebtInput,
  type DebtPatch,
  type DebtPaymentInput,
} from '@/lib/debts';
import {
  addDebtPaymentOwned,
  createDebtOwned,
  deleteDebtOwned,
  deleteDebtPaymentOwned,
  updateDebtOwned,
  type AddDebtPaymentVars,
  type CreateDebtVars,
  type DeleteVars,
  type UpdateDebtVars,
} from '@/lib/ownedMutations';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Debt, DebtPayment } from '@/types/debt';

function debtsScope(userId: string | undefined) {
  return [...debtsKey, userId] as const;
}
function paymentsScope(userId: string | undefined) {
  return [...debtPaymentsKey, userId] as const;
}

/** Borç/alacak kayıtları (0019 yoksa boş). */
export function useDebts() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({ queryKey: debtsScope(userId), queryFn: listDebts, enabled: !!userId });
}

export function useDebtPayments() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: paymentsScope(userId),
    queryFn: listDebtPayments,
    enabled: !!userId,
  });
}

const invalidateAll = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: debtsKey });
  void qc.invalidateQueries({ queryKey: debtPaymentsKey });
};

export function useCreateDebt() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const key = debtsScope(userId);
  return useOwnedMutation(
    (input: DebtInput, ownerUserId): CreateDebtVars => ({ ...input, ownerUserId }),
    {
      mutationKey: ['createDebt'],
      mutationFn: createDebtOwned,
      onMutate: async (input: CreateDebtVars) => {
        await qc.cancelQueries({ queryKey: key });
        const previous = qc.getQueryData<Debt[]>(key);
        const now = new Date().toISOString();
        const optimistic: Debt = {
          id: input.id,
          userId: input.ownerUserId,
          direction: input.direction,
          personName: input.personName.trim(),
          amount: input.amount,
          currency: input.currency,
          accountId: input.accountId ?? null,
          startDate: input.startDate,
          dueDate: input.dueDate ?? null,
          note: input.note?.trim() || null,
          paidAmount: 0,
          settledAt: null,
          createdAt: now,
          updatedAt: now,
        };
        qc.setQueryData<Debt[]>(key, (old) =>
          (old ?? []).some((d) => d.id === input.id) ? (old ?? []) : [optimistic, ...(old ?? [])]
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.previous),
      onSettled: () => invalidateAll(qc),
    }
  );
}

export function useUpdateDebt() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const key = debtsScope(userId);
  return useOwnedMutation(
    (args: { id: string; patch: DebtPatch }, ownerUserId): UpdateDebtVars => ({
      ...args,
      ownerUserId,
    }),
    {
      mutationKey: ['updateDebt'],
      mutationFn: updateDebtOwned,
      onMutate: async ({ id, patch }: UpdateDebtVars) => {
        await qc.cancelQueries({ queryKey: key });
        const previous = qc.getQueryData<Debt[]>(key);
        qc.setQueryData<Debt[]>(key, (old) =>
          (old ?? []).map((d) =>
            d.id === id
              ? {
                  ...d,
                  ...patch,
                  personName: patch.personName?.trim() ?? d.personName,
                  note: patch.note === undefined ? d.note : patch.note?.trim() || null,
                }
              : d
          )
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.previous),
      onSettled: () => invalidateAll(qc),
    }
  );
}

export function useDeleteDebt() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const key = debtsScope(userId);
  const pKey = paymentsScope(userId);
  return useOwnedMutation(ownedById, {
    mutationKey: ['deleteDebt'],
    mutationFn: deleteDebtOwned,
    onMutate: async ({ id }: DeleteVars) => {
      await qc.cancelQueries({ queryKey: key });
      await qc.cancelQueries({ queryKey: pKey });
      const previous = qc.getQueryData<Debt[]>(key);
      const previousPayments = qc.getQueryData<DebtPayment[]>(pKey);
      qc.setQueryData<Debt[]>(key, (old) => (old ?? []).filter((d) => d.id !== id));
      qc.setQueryData<DebtPayment[]>(pKey, (old) => (old ?? []).filter((p) => p.debtId !== id));
      return { previous, previousPayments };
    },
    onError: (_e, _v, ctx) => {
      qc.setQueryData(key, ctx?.previous);
      qc.setQueryData(pKey, ctx?.previousPayments);
    },
    onSettled: () => invalidateAll(qc),
  });
}

export function useAddDebtPayment() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const key = paymentsScope(userId);
  return useOwnedMutation(
    (input: DebtPaymentInput, ownerUserId): AddDebtPaymentVars => ({ ...input, ownerUserId }),
    {
      mutationKey: ['addDebtPayment'],
      mutationFn: addDebtPaymentOwned,
      onMutate: async (input: AddDebtPaymentVars) => {
        await qc.cancelQueries({ queryKey: key });
        const previous = qc.getQueryData<DebtPayment[]>(key);
        const optimistic: DebtPayment = {
          id: input.id,
          userId: input.ownerUserId,
          debtId: input.debtId,
          amount: input.amount,
          date: input.date,
          accountId: input.accountId ?? null,
          note: input.note?.trim() || null,
          createdAt: new Date().toISOString(),
        };
        qc.setQueryData<DebtPayment[]>(key, (old) =>
          (old ?? []).some((p) => p.id === input.id) ? (old ?? []) : [optimistic, ...(old ?? [])]
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.previous),
      onSettled: () => invalidateAll(qc),
    }
  );
}

export function useDeleteDebtPayment() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const key = paymentsScope(userId);
  return useOwnedMutation(ownedById, {
    mutationKey: ['deleteDebtPayment'],
    mutationFn: deleteDebtPaymentOwned,
    onMutate: async ({ id }: DeleteVars) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<DebtPayment[]>(key);
      qc.setQueryData<DebtPayment[]>(key, (old) => (old ?? []).filter((p) => p.id !== id));
      return { previous };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.previous),
    onSettled: () => invalidateAll(qc),
  });
}
