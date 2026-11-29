import { buildRecurringTransaction, findDueAutoRecurrings } from "@/lib/recurring";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { genId } from "@/lib/format";
import { saveJson, STORAGE_KEYS, loadJson } from "@/lib/storage";
import { showToast } from "@/lib/toast";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import type { Category, Recurring, Transaction } from "@/lib/types";

/** `defaultAccountId`: conta usada nos fixos aplicados automaticamente quando o fixo não tem conta. */
export function useTransactionsState({ defaultAccountId }: { defaultAccountId?: string } = {}) {
  const [ready, setReady] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurring, setRecurring] = useState<Recurring[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const recurringRef = useRef<Recurring[]>([]);
  recurringRef.current = recurring;
  const autoAppliedRef = useRef(false);

  // Carregamento inicial do armazenamento local
  useEffect(() => {
    (async () => {
      const [tx, rc, cats] = await Promise.all([
        loadJson<Transaction[]>(STORAGE_KEYS.transactions, []),
        loadJson<Recurring[]>(STORAGE_KEYS.recurring, []),
        loadJson<Category[]>(STORAGE_KEYS.categories, DEFAULT_CATEGORIES),
      ]);

      const mergedCats = [...cats];
      DEFAULT_CATEGORIES.forEach((def) => {
        if (!mergedCats.find((c) => c.id === def.id)) {
          mergedCats.push(def);
        }
      });

      setTransactions(tx);
      recurringRef.current = rc;
      setRecurring(rc);
      setCategories(mergedCats);
      setReady(true);
    })();
  }, []);

  // Aplica automaticamente os fixos marcados com `autoApply` cujo vencimento já chegou no mês
  useEffect(() => {
    if (!ready || autoAppliedRef.current) return;
    autoAppliedRef.current = true;

    const now = new Date();
    const due = findDueAutoRecurrings(recurringRef.current, now);
    if (due.length === 0) return;

    const newTxs: Transaction[] = [];
    const appliedMap = new Map<string, { appliedAt: string; updatedAt: string }>();

    for (const r of due) {
      const built = buildRecurringTransaction(r, now, defaultAccountId);
      if (!built) continue;
      newTxs.push(built.tx);
      appliedMap.set(r.id, { appliedAt: built.appliedAt, updatedAt: built.tx.createdAt });
    }
    if (newTxs.length === 0) return;

    const nextRec = recurringRef.current.map((item) => {
      const info = appliedMap.get(item.id);
      return info ? { ...item, lastApplied: info.appliedAt, updatedAt: info.updatedAt } : item;
    });
    recurringRef.current = nextRec;
    setRecurring(nextRec);
    setTransactions((prevTx) => {
      const nextTx = [...newTxs, ...prevTx];
      void saveJson(STORAGE_KEYS.transactions, nextTx);
      return nextTx;
    });
    void saveJson(STORAGE_KEYS.recurring, nextRec);

    showToast(
      newTxs.length === 1
        ? `Fixo lançado automaticamente: ${newTxs[0]!.description}`
        : `${newTxs.length} fixos lançados automaticamente`,
      "info",
    );
  }, [ready, defaultAccountId]);

  const addTransactionRaw = useCallback(async (tx: Transaction) => {
    const txWithUpdate = tx.updatedAt ? tx : { ...tx, updatedAt: tx.createdAt };
    setTransactions((prev) => {
      const next = [txWithUpdate, ...prev];
      void saveJson(STORAGE_KEYS.transactions, next);
      return next;
    });
  }, []);

  const addTransaction = useCallback(
    async (input: Omit<Transaction, "id" | "createdAt">) => {
      const now = new Date().toISOString();
      const tx: Transaction = {
        ...input,
        id: genId(),
        createdAt: now,
        updatedAt: now,
      };
      await addTransactionRaw(tx);
      return tx;
    },
    [addTransactionRaw]
  );

  const updateTransaction = useCallback(async (id: string, patch: Partial<Transaction>) => {
    const now = new Date().toISOString();
    setTransactions((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: now } : t));
      void saveJson(STORAGE_KEYS.transactions, next);
      return next;
    });
  }, []);

  const removeTransaction = useCallback(async (id: string) => {
    setTransactions((prev) => {
      const next = prev.filter((t) => t.id !== id);
      void saveJson(STORAGE_KEYS.transactions, next);
      return next;
    });
  }, []);

  const removeTransactionsByImportId = useCallback(async (importId: string) => {
    setTransactions((prev) => {
      const next = prev.filter((t) => t.importId !== importId);
      if (next.length === prev.length) return prev;
      void saveJson(STORAGE_KEYS.transactions, next);
      return next;
    });
  }, []);

  const addRecurringRaw = useCallback(async (r: Recurring) => {
    const rWithUpdate = r.updatedAt ? r : { ...r, updatedAt: r.createdAt };
    setRecurring((prev) => {
      const next = [rWithUpdate, ...prev];
      recurringRef.current = next;
      void saveJson(STORAGE_KEYS.recurring, next);
      return next;
    });
  }, []);

  const addRecurring = useCallback(
    async (input: Omit<Recurring, "id" | "createdAt" | "active"> & { active?: boolean; isSubscription?: boolean; autoApply?: boolean }) => {
      const now = new Date().toISOString();
      const r: Recurring = {
        ...input,
        active: input.active ?? true,
        isSubscription: input.isSubscription ?? false,
        autoApply: input.autoApply ?? false,
        id: genId(),
        createdAt: now,
        updatedAt: now,
      };
      await addRecurringRaw(r);
      return r;
    },
    [addRecurringRaw]
  );

  const updateRecurring = useCallback(async (id: string, patch: Partial<Recurring>) => {
    const now = new Date().toISOString();
    setRecurring((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now } : r));
      recurringRef.current = next;
      void saveJson(STORAGE_KEYS.recurring, next);
      return next;
    });
  }, []);

  const removeRecurring = useCallback(async (id: string) => {
    setRecurring((prev) => {
      const next = prev.filter((r) => r.id !== id);
      recurringRef.current = next;
      void saveJson(STORAGE_KEYS.recurring, next);
      return next;
    });
  }, []);

  const applyRecurring = useCallback(async (id: string) => {
    const r = recurringRef.current.find((x) => x.id === id);
    if (!r) return;

    const built = buildRecurringTransaction(r, new Date(), defaultAccountId);
    if (!built) return;
    const { tx, appliedAt } = built;
    const nowIso = tx.createdAt;

    const nextRec = recurringRef.current.map((item) =>
      item.id === id ? { ...item, lastApplied: appliedAt, updatedAt: nowIso } : item
    );
    recurringRef.current = nextRec;
    setRecurring(nextRec);

    setTransactions((prevTx) => {
      const nextTx = [tx, ...prevTx];
      void saveJson(STORAGE_KEYS.transactions, nextTx);
      return nextTx;
    });
    await saveJson(STORAGE_KEYS.recurring, nextRec);
  }, [defaultAccountId]);

  const addCategory = useCallback(async (input: Omit<Category, "id">) => {
    const now = new Date().toISOString();
    const cat: Category = { ...input, id: "cat_" + genId(), updatedAt: now };
    setCategories((prev) => {
      const next = [...prev, cat];
      void saveJson(STORAGE_KEYS.categories, next);
      return next;
    });
    return cat;
  }, []);

  const removeCategory = useCallback(async (id: string) => {
    setCategories((prev) => {
      const target = prev.find((c) => c.id === id);
      if (!target || target.isDefault) return prev;
      const next = prev.filter((c) => c.id !== id);
      void saveJson(STORAGE_KEYS.categories, next);
      return next;
    });
  }, []);

  // Métodos de limpeza e importação de estado
  const clearState = useCallback(async () => {
    setTransactions([]);
    recurringRef.current = [];
    setRecurring([]);
    setCategories(DEFAULT_CATEGORIES);
    await Promise.all([
      saveJson(STORAGE_KEYS.transactions, []),
      saveJson(STORAGE_KEYS.recurring, []),
      saveJson(STORAGE_KEYS.categories, DEFAULT_CATEGORIES),
    ]);
  }, []);

  const importState = useCallback(async (data: {
    transactions?: Transaction[];
    recurring?: Recurring[];
    categories?: Category[];
  }) => {
    if (data.transactions) {
      setTransactions(data.transactions);
      await saveJson(STORAGE_KEYS.transactions, data.transactions);
    }
    if (data.recurring) {
      recurringRef.current = data.recurring;
      setRecurring(data.recurring);
      await saveJson(STORAGE_KEYS.recurring, data.recurring);
    }
    if (data.categories) {
      const mergedCats = [...data.categories];
      DEFAULT_CATEGORIES.forEach((def) => {
        if (!mergedCats.find((c) => c.id === def.id)) {
          mergedCats.push(def);
        }
      });
      setCategories(mergedCats);
      await saveJson(STORAGE_KEYS.categories, mergedCats);
    }
  }, []);

  /** Recarrega transações e fixos do armazenamento (ex.: após a tarefa em segundo plano gravar). */
  const reloadFromStorage = useCallback(async () => {
    const [tx, rc] = await Promise.all([
      loadJson<Transaction[]>(STORAGE_KEYS.transactions, []),
      loadJson<Recurring[]>(STORAGE_KEYS.recurring, []),
    ]);
    setTransactions(tx);
    recurringRef.current = rc;
    setRecurring(rc);
  }, []);

  return useMemo(() => ({
    ready,
    transactions,
    recurring,
    categories,
    addTransactionRaw,
    addTransaction,
    updateTransaction,
    removeTransaction,
    removeTransactionsByImportId,
    addRecurringRaw,
    addRecurring,
    updateRecurring,
    removeRecurring,
    applyRecurring,
    addCategory,
    removeCategory,
    clearState,
    importState,
    reloadFromStorage,
  }), [
    ready,
    transactions,
    recurring,
    categories,
    addTransactionRaw,
    addTransaction,
    updateTransaction,
    removeTransaction,
    removeTransactionsByImportId,
    addRecurringRaw,
    addRecurring,
    updateRecurring,
    removeRecurring,
    applyRecurring,
    addCategory,
    removeCategory,
    clearState,
    importState,
    reloadFromStorage,
  ]);
}
