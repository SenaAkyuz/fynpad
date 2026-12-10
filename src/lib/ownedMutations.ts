import {
  createAccount,
  createTransfer,
  deleteAccount,
  deleteTransfer,
  setAccountArchived,
  updateAccount,
  updateTransfer,
  type AccountInput,
  type AccountPatch,
  type TransferInput,
  type TransferPatch,
} from '@/lib/accounts';
import { deleteBudget, upsertBudget } from '@/lib/budgets';
import { createCategory, deleteCategory, updateCategory } from '@/lib/categories';
import {
  addToGoal,
  createGoal,
  deleteGoal,
  subtractFromGoal,
  updateGoal,
  type GoalPatch,
} from '@/lib/goals';
import { withOwner, type Owned } from '@/lib/mutationOwner';
import {
  createRecurringRule,
  deleteRecurringRule,
  updateRecurringRule,
  type RecurringRulePatch,
} from '@/lib/recurring';
import {
  createSubscription,
  deleteSubscription,
  updateSubscription,
  type SubscriptionPatch,
} from '@/lib/subscriptions';
import {
  addDebtPayment,
  createDebt,
  deleteDebt,
  deleteDebtPayment,
  updateDebt,
  type DebtInput,
  type DebtPatch,
  type DebtPaymentInput,
} from '@/lib/debts';
import { createInstallmentPlan, type InstallmentPlanInput } from '@/lib/installments';
import { createTransaction, deleteTransaction, updateTransaction } from '@/lib/transactions';

/**
 * Sahiplik-korumalı mutation fonksiyonları — TEK kaynak.
 *
 * Hem canlı hook'lar (hooks/use*.ts) hem de restore edilen kuyruk için kaydedilen
 * default'lar (lib/offlineMutations.ts) BURAYI kullanır. İki yerde ayrı sarmalama
 * yapılsaydı biri güncellenmeyi unutulduğunda sahiplik kontrolü sessizce düşerdi.
 *
 * Payload deseni: mutation değişkenleri her zaman `ownerUserId` taşır; `withOwner`
 * çalıştırmadan önce aktif oturumla karşılaştırır, sonra alanı ayıklayıp asıl servis
 * fonksiyonuna geçer. Servis imzaları değişmez.
 */

// — Transactions —
export type CreateTransactionVars = Owned<Parameters<typeof createTransaction>[0]>;
export type UpdateTransactionVars = Owned<{
  id: string;
  patch: Parameters<typeof updateTransaction>[1];
}>;
export type DeleteVars = Owned<{ id: string }>;

export const createTransactionOwned = withOwner(createTransaction);
export const updateTransactionOwned = withOwner(
  ({ id, patch }: { id: string; patch: Parameters<typeof updateTransaction>[1] }) =>
    updateTransaction(id, patch)
);
export const deleteTransactionOwned = withOwner(({ id }: { id: string }) => deleteTransaction(id));

// — Categories —
export type CreateCategoryVars = Owned<Parameters<typeof createCategory>[0]>;
export type UpdateCategoryVars = Owned<{
  id: string;
  patch: Parameters<typeof updateCategory>[1];
}>;

export const createCategoryOwned = withOwner(createCategory);
export const updateCategoryOwned = withOwner(
  ({ id, patch }: { id: string; patch: Parameters<typeof updateCategory>[1] }) =>
    updateCategory(id, patch)
);
export const deleteCategoryOwned = withOwner(({ id }: { id: string }) => deleteCategory(id));

// — Recurring rules —
export type CreateRecurringRuleVars = Owned<Parameters<typeof createRecurringRule>[0]>;
export type UpdateRecurringRuleVars = Owned<{ id: string; patch: RecurringRulePatch }>;

export const createRecurringRuleOwned = withOwner(createRecurringRule);
export const updateRecurringRuleOwned = withOwner(
  ({ id, patch }: { id: string; patch: RecurringRulePatch }) => updateRecurringRule(id, patch)
);
export const deleteRecurringRuleOwned = withOwner(({ id }: { id: string }) =>
  deleteRecurringRule(id)
);

// — Subscriptions —
export type CreateSubscriptionVars = Owned<Parameters<typeof createSubscription>[0]>;
export type UpdateSubscriptionVars = Owned<{ id: string; patch: SubscriptionPatch }>;

export const createSubscriptionOwned = withOwner(createSubscription);
export const updateSubscriptionOwned = withOwner(
  ({ id, patch }: { id: string; patch: SubscriptionPatch }) => updateSubscription(id, patch)
);
export const deleteSubscriptionOwned = withOwner(({ id }: { id: string }) =>
  deleteSubscription(id)
);

// — Goals —
export type CreateGoalVars = Owned<Parameters<typeof createGoal>[0]>;
export type UpdateGoalVars = Owned<{ id: string } & GoalPatch>;
/** contributionId: 0018 katkı geçmişi; eski kuyruktaki mutasyonlarda yoktur (eski yol). */
export type GoalAmountVars = Owned<{ id: string; amount: number; contributionId?: string }>;

export const createGoalOwned = withOwner(createGoal);
export const updateGoalOwned = withOwner((input: { id: string } & GoalPatch) => updateGoal(input));
export const deleteGoalOwned = withOwner(({ id }: { id: string }) => deleteGoal(id));
export const addToGoalOwned = withOwner(
  ({ id, amount, contributionId }: { id: string; amount: number; contributionId?: string }) =>
    addToGoal(id, amount, contributionId)
);
export const subtractFromGoalOwned = withOwner(
  ({ id, amount, contributionId }: { id: string; amount: number; contributionId?: string }) =>
    subtractFromGoal(id, amount, contributionId)
);

// — Budgets —
export type UpsertBudgetVars = Owned<Parameters<typeof upsertBudget>[0]>;

export const upsertBudgetOwned = withOwner(upsertBudget);
export const deleteBudgetOwned = withOwner(({ id }: { id: string }) => deleteBudget(id));

// — Accounts / Transfers (0017) —
export type CreateAccountVars = Owned<AccountInput>;
export type UpdateAccountVars = Owned<{ id: string; patch: AccountPatch }>;
export type ArchiveAccountVars = Owned<{ id: string; archived: boolean }>;
export type CreateTransferVars = Owned<TransferInput>;
export type UpdateTransferVars = Owned<{ id: string; patch: TransferPatch }>;

export const createAccountOwned = withOwner(createAccount);
export const updateAccountOwned = withOwner(({ id, patch }: { id: string; patch: AccountPatch }) =>
  updateAccount(id, patch)
);
export const archiveAccountOwned = withOwner(
  ({ id, archived }: { id: string; archived: boolean }) => setAccountArchived(id, archived)
);
export const deleteAccountOwned = withOwner(({ id }: { id: string }) => deleteAccount(id));
export const createTransferOwned = withOwner(createTransfer);
export const updateTransferOwned = withOwner(
  ({ id, patch }: { id: string; patch: TransferPatch }) => updateTransfer(id, patch)
);
export const deleteTransferOwned = withOwner(({ id }: { id: string }) => deleteTransfer(id));

// — Taksit / Borç-alacak (0019) —
export type CreateInstallmentPlanVars = Owned<InstallmentPlanInput>;
export type CreateDebtVars = Owned<DebtInput>;
export type UpdateDebtVars = Owned<{ id: string; patch: DebtPatch }>;
export type AddDebtPaymentVars = Owned<DebtPaymentInput>;

export const createInstallmentPlanOwned = withOwner(createInstallmentPlan);
export const createDebtOwned = withOwner(createDebt);
export const updateDebtOwned = withOwner(({ id, patch }: { id: string; patch: DebtPatch }) =>
  updateDebt(id, patch)
);
export const deleteDebtOwned = withOwner(({ id }: { id: string }) => deleteDebt(id));
export const addDebtPaymentOwned = withOwner(addDebtPayment);
export const deleteDebtPaymentOwned = withOwner(({ id }: { id: string }) => deleteDebtPayment(id));
