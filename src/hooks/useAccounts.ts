import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { accountsKey, transfersKey } from '@/hooks/queryKeys';
import { useDebtPayments, useDebts } from '@/hooks/useDebts';
import { ownedById, useOwnedMutation } from '@/hooks/useOwnedMutation';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useAppStore } from '@/stores/useAppStore';
import { useProfile } from '@/hooks/useProfile';
import { useTransactions } from '@/hooks/useTransactions';
import {
  accountFlowsById,
  computeAccountBalances,
  ensureDefaultAccount,
  listAccounts,
  listTransfers,
  sortAccounts,
  type AccountInput,
  type AccountPatch,
  type TransferInput,
  type TransferPatch,
} from '@/lib/accounts';
import { debtAccountFlows } from '@/lib/debts';
import {
  archiveAccountOwned,
  createAccountOwned,
  createTransferOwned,
  deleteAccountOwned,
  deleteTransferOwned,
  updateAccountOwned,
  updateTransferOwned,
  type ArchiveAccountVars,
  type CreateAccountVars,
  type CreateTransferVars,
  type DeleteVars,
  type UpdateAccountVars,
  type UpdateTransferVars,
} from '@/lib/ownedMutations';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Account, Transfer } from '@/types/account';
import type { Currency } from '@/types/transaction';

function accountsScope(userId: string | undefined) {
  return [...accountsKey, userId] as const;
}
function transfersScope(userId: string | undefined) {
  return [...transfersKey, userId] as const;
}

/**
 * Kullanıcının hesapları (arşivliler dahil; ekranlar filtreler). İlk kullanımda hiç hesap yoksa
 * profil para biriminde varsayılan "Ana Hesap" oluşturulur (0017 sonrası kayıt olanlar için).
 */
export function useAccounts() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data: profile } = useProfile();
  const mainCurrency = useMainCurrency();
  // İlk hesap ana para biriminde açılır (yeni kullanıcıda cihaz bölgesinin önerisi).
  // Ana para birimi hazır olmadan (MainCurrencyBootstrap) varsayılan hesap açılmaz.
  const mainReady = useAppStore((s) => s.mainCurrencyUserId === userId && s.mainCurrency !== null);
  const defaultCurrency: Currency | undefined =
    profile && (mainReady || profile.mainCurrency) ? mainCurrency : undefined;
  return useQuery({
    queryKey: accountsScope(userId),
    queryFn: async () => {
      const accounts = await listAccounts();
      if (accounts.length === 0 && defaultCurrency) {
        await ensureDefaultAccount(defaultCurrency);
        return sortAccounts(await listAccounts());
      }
      return sortAccounts(accounts);
    },
    enabled: !!userId && !!defaultCurrency,
  });
}

export function useTransfers() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: transfersScope(userId),
    queryFn: listTransfers,
    enabled: !!userId,
  });
}

/**
 * Hesaplar + güncel bakiyeler (kuruş tabanlı, çevrimdışı eklenenler dahil). 0019: hesaba bağlı
 * borç/alacak kayıtları ve ödemeleri de bakiyeye girer (gelir/gider olmadan).
 */
export function useAccountBalances() {
  const accounts = useAccounts();
  const transactions = useTransactions();
  const transfers = useTransfers();
  const debts = useDebts();
  const payments = useDebtPayments();
  const debtFlows = useMemo(
    () => debtAccountFlows(debts.data ?? [], payments.data ?? []),
    [debts.data, payments.data]
  );
  const balances = useMemo(
    () =>
      computeAccountBalances(
        accounts.data ?? [],
        transactions.data ?? [],
        transfers.data ?? [],
        debtFlows
      ),
    [accounts.data, transactions.data, transfers.data, debtFlows]
  );
  /** Hesap başına tarihli hareketler (ekstre, geçmiş net varlık). */
  const flows = useMemo(
    () =>
      accountFlowsById(accounts.data ?? [], transactions.data ?? [], transfers.data ?? [], debtFlows),
    [accounts.data, transactions.data, transfers.data, debtFlows]
  );
  return {
    accounts: accounts.data ?? [],
    transfers: transfers.data ?? [],
    transactions: transactions.data ?? [],
    debts: debts.data ?? [],
    debtPayments: payments.data ?? [],
    balances,
    flows,
    isLoading: accounts.isLoading || transactions.isLoading || transfers.isLoading,
    isError: accounts.isError || transfers.isError,
    refetch: () => Promise.all([accounts.refetch(), transfers.refetch(), transactions.refetch()]),
  };
}

// ───────────────────────── Hesap mutasyonları ─────────────────────────

export function useCreateAccount() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = accountsScope(userId);
  return useOwnedMutation(
    (input: AccountInput, ownerUserId): CreateAccountVars => ({ ...input, ownerUserId }),
    {
      mutationKey: ['createAccount'],
      mutationFn: createAccountOwned,
      onMutate: async (input: CreateAccountVars) => {
        await qc.cancelQueries({ queryKey: scope });
        const previous = qc.getQueryData<Account[]>(scope);
        const now = new Date().toISOString();
        const isCard = input.type === 'credit_card';
        const optimistic: Account = {
          id: input.id,
          userId: input.ownerUserId,
          name: input.name.trim(),
          type: input.type,
          currency: input.currency,
          openingBalance: input.openingBalance,
          iconKey: input.iconKey ?? null,
          creditLimit: isCard ? (input.creditLimit ?? null) : null,
          statementDay: isCard ? (input.statementDay ?? null) : null,
          dueDay: isCard ? (input.dueDay ?? null) : null,
          isDefault: false,
          sortOrder: Number.MAX_SAFE_INTEGER,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        qc.setQueryData<Account[]>(scope, (old) => sortAccounts([...(old ?? []), optimistic]));
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
      onSettled: () => void qc.invalidateQueries({ queryKey: accountsKey }),
    }
  );
}

type UpdateAccountArgs = { id: string; patch: AccountPatch };

export function useUpdateAccount() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = accountsScope(userId);
  return useOwnedMutation(
    (args: UpdateAccountArgs, ownerUserId): UpdateAccountVars => ({ ...args, ownerUserId }),
    {
      mutationKey: ['updateAccount'],
      mutationFn: updateAccountOwned,
      onMutate: async ({ id, patch }: UpdateAccountVars) => {
        await qc.cancelQueries({ queryKey: scope });
        const previous = qc.getQueryData<Account[]>(scope);
        qc.setQueryData<Account[]>(scope, (old) =>
          (old ?? []).map((a) => (a.id === id ? { ...a, ...patch, name: patch.name ?? a.name } : a))
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
      onSettled: () => void qc.invalidateQueries({ queryKey: accountsKey }),
    }
  );
}

export function useArchiveAccount() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = accountsScope(userId);
  return useOwnedMutation(
    (args: { id: string; archived: boolean }, ownerUserId): ArchiveAccountVars => ({
      ...args,
      ownerUserId,
    }),
    {
      mutationKey: ['archiveAccount'],
      mutationFn: archiveAccountOwned,
      onMutate: async ({ id, archived }: ArchiveAccountVars) => {
        await qc.cancelQueries({ queryKey: scope });
        const previous = qc.getQueryData<Account[]>(scope);
        const at = archived ? new Date().toISOString() : null;
        qc.setQueryData<Account[]>(scope, (old) =>
          (old ?? []).map((a) => (a.id === id ? { ...a, archivedAt: at } : a))
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
      onSettled: () => void qc.invalidateQueries({ queryKey: accountsKey }),
    }
  );
}

export function useDeleteAccount() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = accountsScope(userId);
  return useOwnedMutation(ownedById, {
    mutationKey: ['deleteAccount'],
    mutationFn: deleteAccountOwned,
    onMutate: async ({ id }: DeleteVars) => {
      await qc.cancelQueries({ queryKey: scope });
      const previous = qc.getQueryData<Account[]>(scope);
      qc.setQueryData<Account[]>(scope, (old) => (old ?? []).filter((a) => a.id !== id));
      return { previous };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
    onSettled: () => void qc.invalidateQueries({ queryKey: accountsKey }),
  });
}

// ───────────────────────── Transfer mutasyonları ─────────────────────────

export function useCreateTransfer() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = transfersScope(userId);
  return useOwnedMutation(
    (input: TransferInput, ownerUserId): CreateTransferVars => ({ ...input, ownerUserId }),
    {
      mutationKey: ['createTransfer'],
      mutationFn: createTransferOwned,
      onMutate: async (input: CreateTransferVars) => {
        await qc.cancelQueries({ queryKey: scope });
        const previous = qc.getQueryData<Transfer[]>(scope);
        const now = new Date().toISOString();
        const optimistic: Transfer = {
          id: input.id,
          userId: input.ownerUserId,
          fromAccountId: input.fromAccountId,
          toAccountId: input.toAccountId,
          fromAmount: input.fromAmount,
          toAmount: input.toAmount,
          date: input.date,
          note: input.note?.trim() || null,
          createdAt: now,
          updatedAt: now,
        };
        // Çevrimdışı tekrar: aynı id zaten listede ise ikinci kez eklenmez.
        qc.setQueryData<Transfer[]>(scope, (old) =>
          (old ?? []).some((t) => t.id === input.id) ? (old ?? []) : [optimistic, ...(old ?? [])]
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
      onSettled: () => void qc.invalidateQueries({ queryKey: transfersKey }),
    }
  );
}

type UpdateTransferArgs = { id: string; patch: TransferPatch };

export function useUpdateTransfer() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = transfersScope(userId);
  return useOwnedMutation(
    (args: UpdateTransferArgs, ownerUserId): UpdateTransferVars => ({ ...args, ownerUserId }),
    {
      mutationKey: ['updateTransfer'],
      mutationFn: updateTransferOwned,
      onMutate: async ({ id, patch }: UpdateTransferVars) => {
        await qc.cancelQueries({ queryKey: scope });
        const previous = qc.getQueryData<Transfer[]>(scope);
        qc.setQueryData<Transfer[]>(scope, (old) =>
          (old ?? []).map((t) =>
            t.id === id
              ? {
                  ...t,
                  ...patch,
                  note: patch.note === undefined ? t.note : patch.note?.trim() || null,
                }
              : t
          )
        );
        return { previous };
      },
      onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
      onSettled: () => void qc.invalidateQueries({ queryKey: transfersKey }),
    }
  );
}

export function useDeleteTransfer() {
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const scope = transfersScope(userId);
  return useOwnedMutation(ownedById, {
    mutationKey: ['deleteTransfer'],
    mutationFn: deleteTransferOwned,
    onMutate: async ({ id }: DeleteVars) => {
      await qc.cancelQueries({ queryKey: scope });
      const previous = qc.getQueryData<Transfer[]>(scope);
      qc.setQueryData<Transfer[]>(scope, (old) => (old ?? []).filter((t) => t.id !== id));
      return { previous };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(scope, ctx?.previous),
    onSettled: () => void qc.invalidateQueries({ queryKey: transfersKey }),
  });
}
