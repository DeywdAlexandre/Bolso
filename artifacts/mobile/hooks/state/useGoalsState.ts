import { computeGoalYields } from "@/lib/goalYield";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { genId } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import { saveJson, STORAGE_KEYS, loadJson } from "@/lib/storage";
import type { Goal, GoalDeposit, PaymentMethod, Transaction } from "@/lib/types";

export type AddGoalDepositInput = Omit<GoalDeposit, "id" | "createdAt" | "type"> & {
  type?: GoalDeposit["type"];
  createTransaction?: boolean;
  accountId?: string;
  paymentMethod?: PaymentMethod;
};

interface UseGoalsStateProps {
  addTransaction: (
    input: Omit<Transaction, "id" | "createdAt">,
    opts?: { useDefaultAccount?: boolean },
  ) => Promise<Transaction>;
  removeTransaction?: (id: string) => Promise<void>;
}

export function useGoalsState({ addTransaction, removeTransaction }: UseGoalsStateProps) {
  const [ready, setReady] = useState(false);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalDeposits, setGoalDeposits] = useState<GoalDeposit[]>([]);

  const goalsRef = useRef(goals);
  goalsRef.current = goals;
  const depositsRef = useRef(goalDeposits);
  depositsRef.current = goalDeposits;

  // Carregamento inicial do armazenamento local
  useEffect(() => {
    (async () => {
      const [g, gd] = await Promise.all([
        loadJson<Goal[]>(STORAGE_KEYS.goals, []),
        loadJson<GoalDeposit[]>(STORAGE_KEYS.goalDeposits, []),
      ]);

      setGoals(g);
      setGoalDeposits(gd);
      setReady(true);
    })();
  }, []);

  // Lógica automática de rendimento mensal das metas (juros)
  useEffect(() => {
    if (!ready) return;
    const { goals: updatedGoals, deposits: newDeposits } = computeGoalYields(goals, new Date());

    if (newDeposits.length > 0) {
      const allGD = [...newDeposits, ...goalDeposits];
      setGoalDeposits(allGD);
      setGoals(updatedGoals);
      void saveJson(STORAGE_KEYS.goalDeposits, allGD);
      void saveJson(STORAGE_KEYS.goals, updatedGoals);
    }
  }, [ready]);

  const addGoal = useCallback(async (input: Omit<Goal, "id" | "createdAt" | "currentAmount">) => {
    const now = new Date().toISOString();
    const g: Goal = {
      ...input,
      id: "goal_" + genId(),
      currentAmount: 0,
      createdAt: now,
      updatedAt: now,
    };
    setGoals((prev) => {
      const next = [g, ...prev];
      void saveJson(STORAGE_KEYS.goals, next);
      return next;
    });
    return g;
  }, []);

  const updateGoal = useCallback(async (id: string, patch: Partial<Goal>) => {
    const now = new Date().toISOString();
    setGoals((prev) => {
      const next = prev.map((g) => (g.id === id ? { ...g, ...patch, updatedAt: now } : g));
      void saveJson(STORAGE_KEYS.goals, next);
      return next;
    });
  }, []);

  const removeGoal = useCallback(async (id: string) => {
    setGoals((prev) => {
      const next = prev.filter((g) => g.id !== id);
      void saveJson(STORAGE_KEYS.goals, next);
      return next;
    });
    setGoalDeposits((prev) => {
      const next = prev.filter((d) => d.goalId !== id);
      void saveJson(STORAGE_KEYS.goalDeposits, next);
      return next;
    });
  }, []);

  const addGoalDeposit = useCallback(
    async (input: AddGoalDepositInput) => {
      const now = new Date().toISOString();
      const { createTransaction, type: rawType, accountId, paymentMethod, ...rest } = input;
      const type = rawType || "deposit";
      const targetGoal = goalsRef.current.find((g) => g.id === rest.goalId);
      let txId: string | undefined;

      if (createTransaction && type !== "yield") {
        const isWithdraw = type === "withdraw";
        const tx = await addTransaction(
          {
            type: isWithdraw ? "income" : "expense",
            amount: rest.amount,
            categoryId: isWithdraw ? "cat_investments" : "savings",
            description: `${isWithdraw ? "Resgate Meta" : "Depósito Meta"}: ${targetGoal?.name || ""}`,
            date: rest.date,
            accountId,
            paymentMethod,
          },
          accountId !== undefined ? { useDefaultAccount: false } : undefined,
        );
        txId = tx.id;
      }

      const gd: GoalDeposit = {
        ...rest,
        id: "gd_" + genId(),
        type,
        transactionId: txId,
        createdAt: now,
        updatedAt: now,
      };

      setGoalDeposits((prev) => {
        const next = [gd, ...prev];
        void saveJson(STORAGE_KEYS.goalDeposits, next);
        return next;
      });

      const delta = type === "withdraw" ? -rest.amount : rest.amount;
      setGoals((prev) => {
        const next = prev.map((g) =>
          g.id === rest.goalId
            ? {
                ...g,
                currentAmount: roundMoney(Math.max(0, (g.currentAmount || 0) + delta)),
                updatedAt: now,
              }
            : g,
        );
        void saveJson(STORAGE_KEYS.goals, next);
        return next;
      });

      return gd;
    },
    [addTransaction],
  );

  const removeGoalDeposit = useCallback(
    async (depositId: string) => {
      const target = depositsRef.current.find((d) => d.id === depositId);
      if (!target) return;

      if (target.transactionId && removeTransaction) {
        await removeTransaction(target.transactionId);
      }

      setGoalDeposits((prev) => {
        const next = prev.filter((d) => d.id !== depositId);
        void saveJson(STORAGE_KEYS.goalDeposits, next);
        return next;
      });

      const reverseDelta = target.type === "withdraw" ? target.amount : -target.amount;
      const now = new Date().toISOString();
      setGoals((prev) => {
        const next = prev.map((g) =>
          g.id === target.goalId
            ? {
                ...g,
                currentAmount: roundMoney(Math.max(0, (g.currentAmount || 0) + reverseDelta)),
                updatedAt: now,
              }
            : g,
        );
        void saveJson(STORAGE_KEYS.goals, next);
        return next;
      });
    },
    [removeTransaction],
  );

  // Métodos de limpeza e importação de estado
  const clearState = useCallback(async () => {
    setGoals([]);
    setGoalDeposits([]);
    await Promise.all([
      saveJson(STORAGE_KEYS.goals, []),
      saveJson(STORAGE_KEYS.goalDeposits, []),
    ]);
  }, []);

  const importState = useCallback(async (data: {
    goals?: Goal[];
    goalDeposits?: GoalDeposit[];
  }) => {
    if (data.goals) {
      setGoals(data.goals);
      await saveJson(STORAGE_KEYS.goals, data.goals);
    }
    if (data.goalDeposits) {
      setGoalDeposits(data.goalDeposits);
      await saveJson(STORAGE_KEYS.goalDeposits, data.goalDeposits);
    }
  }, []);

  /** Recarrega metas e depósitos do armazenamento (ex.: após a tarefa em segundo plano gravar). */
  const reloadFromStorage = useCallback(async () => {
    const [g, gd] = await Promise.all([
      loadJson<Goal[]>(STORAGE_KEYS.goals, []),
      loadJson<GoalDeposit[]>(STORAGE_KEYS.goalDeposits, []),
    ]);
    setGoals(g);
    setGoalDeposits(gd);
  }, []);

  return useMemo(() => ({
    ready,
    goals,
    goalDeposits,
    addGoal,
    updateGoal,
    removeGoal,
    addGoalDeposit,
    removeGoalDeposit,
    clearState,
    importState,
    reloadFromStorage,
  }), [
    ready,
    goals,
    goalDeposits,
    addGoal,
    updateGoal,
    removeGoal,
    addGoalDeposit,
    removeGoalDeposit,
    clearState,
    importState,
    reloadFromStorage,
  ]);
}
