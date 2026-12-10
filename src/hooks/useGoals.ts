import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';

import { ownedById, useOwnedMutation } from '@/hooks/useOwnedMutation';
import { toISODate } from '@/lib/format';
import {
  createGoal,
  listGoalContributions,
  listGoalContributionsBetween,
  GOAL_PACE_WINDOW_DAYS,
  listGoals,
  type GoalPatch,
} from '@/lib/goals';
import {
  addToGoalOwned,
  createGoalOwned,
  deleteGoalOwned,
  subtractFromGoalOwned,
  updateGoalOwned,
  type CreateGoalVars,
  type GoalAmountVars,
  type UpdateGoalVars,
} from '@/lib/ownedMutations';
import { useAuthStore } from '@/stores/useAuthStore';

/** ÖNEK key — invalidation'lar bunu kullanır; gerçek key userId taşır (bkz. useTransactions). */
export const goalsKey = ['goals'] as const;

export function useGoals() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: [...goalsKey, userId],
    queryFn: listGoals,
    enabled: !!userId,
  });
}

type AmountArgs = { id: string; amount: number };

/** Katkı geçmişi anahtarı (hedef başına). */
export const goalContributionsKey = ['goalContributions'] as const;

export function useGoalContributions(goalId: string | undefined) {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: [...goalContributionsKey, userId, goalId],
    queryFn: () => listGoalContributions(goalId!),
    enabled: !!userId && !!goalId,
  });
}

/**
 * İçinde bulunulan takvim ayındaki gerçek hedef katkıları (tüm hedefler). Aylık birikim
 * karşılaştırması gelir−gider farkını değil bunu kullanır. Anahtar goalContributionsKey önekli →
 * katkı ekleme/çıkarma sonrası invalidation bunu da yeniler.
 */
export function useMonthGoalContributions() {
  const userId = useAuthStore((s) => s.user?.id);
  const now = new Date();
  const from = toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  const to = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  return useQuery({
    queryKey: [...goalContributionsKey, userId, 'month', from],
    queryFn: () => listGoalContributionsBetween(from, to),
    enabled: !!userId,
  });
}

/**
 * Son 90 günün hedef katkıları (tüm hedefler) → hedef kartındaki "bu hızla" projeksiyonu.
 * goalContributionsKey önekli: katkı ekleme/çıkarma sonrası kendiliğinden yenilenir.
 */
export function useRecentGoalContributions() {
  const userId = useAuthStore((s) => s.user?.id);
  const now = new Date();
  const from = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - GOAL_PACE_WINDOW_DAYS));
  const to = toISODate(now);
  return useQuery({
    queryKey: [...goalContributionsKey, userId, 'recent', from],
    queryFn: () => listGoalContributionsBetween(from, to),
    enabled: !!userId,
  });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useOwnedMutation(
    (input: Parameters<typeof createGoal>[0], ownerUserId): CreateGoalVars => ({
      ...input,
      ownerUserId,
    }),
    {
      mutationKey: ['createGoal'],
      mutationFn: createGoalOwned,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: goalsKey });
      },
    }
  );
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useOwnedMutation(
    (input: { id: string } & GoalPatch, ownerUserId): UpdateGoalVars => ({
      ...input,
      ownerUserId,
    }),
    {
      mutationKey: ['updateGoal'],
      mutationFn: updateGoalOwned,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: goalsKey });
        // Tutar elle değiştiyse sunucu 'adjustment' katkısı yazar.
        void qc.invalidateQueries({ queryKey: goalContributionsKey });
      },
    }
  );
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useOwnedMutation(ownedById, {
    mutationKey: ['deleteGoal'],
    mutationFn: deleteGoalOwned,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: goalsKey });
    },
  });
}

export function useAddToGoal() {
  const qc = useQueryClient();
  return useOwnedMutation(
    // Sabit istemci kimliği mutate anında üretilir → çevrimdışı tekrar tek katkı.
    (args: AmountArgs, ownerUserId): GoalAmountVars => ({
      ...args,
      contributionId: Crypto.randomUUID(),
      ownerUserId,
    }),
    {
      mutationKey: ['addToGoal'],
      mutationFn: addToGoalOwned,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: goalsKey });
        void qc.invalidateQueries({ queryKey: goalContributionsKey });
      },
    }
  );
}

export function useSubtractFromGoal() {
  const qc = useQueryClient();
  return useOwnedMutation(
    // Sabit istemci kimliği mutate anında üretilir → çevrimdışı tekrar tek katkı.
    (args: AmountArgs, ownerUserId): GoalAmountVars => ({
      ...args,
      contributionId: Crypto.randomUUID(),
      ownerUserId,
    }),
    {
      mutationKey: ['subtractFromGoal'],
      mutationFn: subtractFromGoalOwned,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: goalsKey });
        void qc.invalidateQueries({ queryKey: goalContributionsKey });
      },
    }
  );
}
