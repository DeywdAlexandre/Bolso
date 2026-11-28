import { useCallback, useEffect, useMemo, useState } from "react";
import { genId } from "@/lib/format";
import { loadJson, saveJson, STORAGE_KEYS } from "@/lib/storage";
import type { CategoryBudget } from "@/lib/types";

export function useBudgetsState() {
  const [ready, setReady] = useState(false);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);

  useEffect(() => {
    (async () => {
      const loaded = await loadJson<CategoryBudget[]>(STORAGE_KEYS.budgets, []);
      setBudgets(loaded);
      setReady(true);
    })();
  }, []);

  /** Cria ou atualiza o teto mensal de uma categoria de despesa. */
  const upsertBudget = useCallback(async (categoryId: string, monthlyLimit: number) => {
    const now = new Date().toISOString();
    let result: CategoryBudget | null = null;
    setBudgets((prev) => {
      const existing = prev.find((b) => b.categoryId === categoryId);
      const next = existing
        ? prev.map((b) => {
            if (b.categoryId !== categoryId) return b;
            result = { ...b, monthlyLimit, updatedAt: now };
            return result;
          })
        : (() => {
            result = {
              id: "bdg_" + genId(),
              categoryId,
              monthlyLimit,
              createdAt: now,
              updatedAt: now,
            };
            return [...prev, result];
          })();
      void saveJson(STORAGE_KEYS.budgets, next);
      return next;
    });
    return (
      result ?? {
        id: "bdg_" + genId(),
        categoryId,
        monthlyLimit,
        createdAt: now,
        updatedAt: now,
      }
    );
  }, []);

  const removeBudget = useCallback(async (categoryIdOrId: string) => {
    setBudgets((prev) => {
      const next = prev.filter((b) => b.id !== categoryIdOrId && b.categoryId !== categoryIdOrId);
      void saveJson(STORAGE_KEYS.budgets, next);
      return next;
    });
  }, []);

  const clearState = useCallback(async () => {
    setBudgets([]);
    await saveJson(STORAGE_KEYS.budgets, []);
  }, []);

  const importState = useCallback(async (data: { budgets?: CategoryBudget[] }) => {
    if (data.budgets) {
      setBudgets(data.budgets);
      await saveJson(STORAGE_KEYS.budgets, data.budgets);
    }
  }, []);

  return useMemo(
    () => ({
      ready,
      budgets,
      upsertBudget,
      removeBudget,
      clearState,
      importState,
    }),
    [ready, budgets, upsertBudget, removeBudget, clearState, importState],
  );
}
