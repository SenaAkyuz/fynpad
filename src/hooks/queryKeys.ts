/**
 * Paylaşılan React Query key sabitleri. useSubscriptions ↔ useRecurringRules arasındaki
 * dairesel import'u kırmak için buraya taşındı — her iki hook (ve offlineMutations) key'leri
 * birbirinden değil buradan import eder.
 */
export const subscriptionsKey = ['subscriptions'] as const;
export const recurringRulesKey = ['recurring-rules'] as const;
/** Hesaplar ve transferler (0017). Gerçek key: [...önek, userId]. */
export const accountsKey = ['accounts'] as const;
export const transfersKey = ['transfers'] as const;
/** Taksit planları ve borç/alacak (0019). Gerçek key: [...önek, userId]. */
export const installmentPlansKey = ['installment-plans'] as const;
export const debtsKey = ['debts'] as const;
export const debtPaymentsKey = ['debt-payments'] as const;
/** İçe aktarma partileri (0020). Gerçek key: [...önek, userId]. */
export const importBatchesKey = ['import-batches'] as const;
