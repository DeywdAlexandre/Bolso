import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { genId } from "@/lib/format";
import { saveJson, STORAGE_KEYS, loadJson } from "@/lib/storage";
import type {
  Vehicle,
  Fueling,
  OilChange,
  VehicleExpense,
  VehicleReminder,
  Transaction,
  PaymentMethod,
} from "@/lib/types";

export type AddVehicleExpenseOptions = {
  createTransaction?: boolean;
  accountId?: string;
  paymentMethod?: PaymentMethod;
};

interface UseVehiclesStateProps {
  addTransaction: (
    input: Omit<Transaction, "id" | "createdAt">,
    opts?: { useDefaultAccount?: boolean },
  ) => Promise<Transaction>;
  updateTransaction?: (id: string, patch: Partial<Transaction>) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
}

export function useVehiclesState({
  addTransaction,
  updateTransaction,
  removeTransaction,
}: UseVehiclesStateProps) {
  const [ready, setReady] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fuelings, setFuelings] = useState<Fueling[]>([]);
  const [oilChanges, setOilChanges] = useState<OilChange[]>([]);
  const [vehicleExpenses, setVehicleExpenses] = useState<VehicleExpense[]>([]);
  const [vehicleReminders, setVehicleReminders] = useState<VehicleReminder[]>([]);
  const expensesRef = useRef<VehicleExpense[]>([]);
  expensesRef.current = vehicleExpenses;

  // Carregamento inicial do armazenamento local
  useEffect(() => {
    (async () => {
      const [veh, fue, oil, vex, vrm] = await Promise.all([
        loadJson<Vehicle[]>(STORAGE_KEYS.vehicles, []),
        loadJson<Fueling[]>(STORAGE_KEYS.fuelings, []),
        loadJson<OilChange[]>(STORAGE_KEYS.oilChanges, []),
        loadJson<VehicleExpense[]>(STORAGE_KEYS.vehicleExpenses, []),
        loadJson<VehicleReminder[]>(STORAGE_KEYS.vehicleReminders, []),
      ]);

      setVehicles(veh);
      setFuelings(fue);
      setOilChanges(oil);
      setVehicleExpenses(vex);
      setVehicleReminders(vrm);
      setReady(true);
    })();
  }, []);

  const addVehicle = useCallback(async (input: Omit<Vehicle, "id" | "createdAt">) => {
    const now = new Date().toISOString();
    const v: Vehicle = { ...input, id: "veh_" + genId(), createdAt: now, updatedAt: now };
    setVehicles((prev) => {
      const next = [v, ...prev];
      void saveJson(STORAGE_KEYS.vehicles, next);
      return next;
    });
    return v;
  }, []);

  const updateVehicle = useCallback(async (id: string, patch: Partial<Vehicle>) => {
    const now = new Date().toISOString();
    setVehicles((prev) => {
      const next = prev.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: now } : v));
      void saveJson(STORAGE_KEYS.vehicles, next);
      return next;
    });
  }, []);

  const removeVehicle = useCallback(async (id: string) => {
    setVehicles((prev) => {
      const next = prev.filter((v) => v.id !== id);
      void saveJson(STORAGE_KEYS.vehicles, next);
      return next;
    });
    setFuelings((prev) => {
      const next = prev.filter((f) => f.vehicleId !== id);
      void saveJson(STORAGE_KEYS.fuelings, next);
      return next;
    });
    setOilChanges((prev) => {
      const next = prev.filter((o) => o.vehicleId !== id);
      void saveJson(STORAGE_KEYS.oilChanges, next);
      return next;
    });
    setVehicleExpenses((prev) => {
      const next = prev.filter((e) => e.vehicleId !== id);
      void saveJson(STORAGE_KEYS.vehicleExpenses, next);
      return next;
    });
    setVehicleReminders((prev) => {
      const next = prev.filter((r) => r.vehicleId !== id);
      void saveJson(STORAGE_KEYS.vehicleReminders, next);
      return next;
    });
  }, []);

  const addVehicleReminder = useCallback(async (input: Omit<VehicleReminder, "id" | "createdAt">) => {
    const now = new Date().toISOString();
    const r: VehicleReminder = { ...input, id: "vrm_" + genId(), createdAt: now, updatedAt: now };
    setVehicleReminders((prev) => {
      const next = [r, ...prev];
      void saveJson(STORAGE_KEYS.vehicleReminders, next);
      return next;
    });
    return r;
  }, []);

  const updateVehicleReminder = useCallback(async (id: string, patch: Partial<VehicleReminder>) => {
    const now = new Date().toISOString();
    setVehicleReminders((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now } : r));
      void saveJson(STORAGE_KEYS.vehicleReminders, next);
      return next;
    });
  }, []);

  const removeVehicleReminder = useCallback(async (id: string) => {
    setVehicleReminders((prev) => {
      const next = prev.filter((r) => r.id !== id);
      void saveJson(STORAGE_KEYS.vehicleReminders, next);
      return next;
    });
  }, []);

  const addFueling = useCallback(async (input: Omit<Fueling, "id" | "createdAt">) => {
    const now = new Date().toISOString();
    const f: Fueling = { ...input, id: "fue_" + genId(), createdAt: now, updatedAt: now };
    setFuelings((prev) => {
      const next = [f, ...prev];
      void saveJson(STORAGE_KEYS.fuelings, next);
      return next;
    });
    return f;
  }, []);

  const updateFueling = useCallback(async (id: string, patch: Partial<Fueling>) => {
    const now = new Date().toISOString();
    setFuelings((prev) => {
      const next = prev.map((f) => (f.id === id ? { ...f, ...patch, updatedAt: now } : f));
      void saveJson(STORAGE_KEYS.fuelings, next);
      return next;
    });
  }, []);

  const removeFueling = useCallback(async (id: string) => {
    setFuelings((prev) => {
      const next = prev.filter((f) => f.id !== id);
      void saveJson(STORAGE_KEYS.fuelings, next);
      return next;
    });
  }, []);

  const addOilChange = useCallback(async (input: Omit<OilChange, "id" | "createdAt">) => {
    const now = new Date().toISOString();
    const o: OilChange = { ...input, id: "oil_" + genId(), createdAt: now, updatedAt: now };
    setOilChanges((prev) => {
      const next = [o, ...prev];
      void saveJson(STORAGE_KEYS.oilChanges, next);
      return next;
    });
    return o;
  }, []);

  const updateOilChange = useCallback(async (id: string, patch: Partial<OilChange>) => {
    const now = new Date().toISOString();
    setOilChanges((prev) => {
      const next = prev.map((o) => (o.id === id ? { ...o, ...patch, updatedAt: now } : o));
      void saveJson(STORAGE_KEYS.oilChanges, next);
      return next;
    });
  }, []);

  const removeOilChange = useCallback(async (id: string) => {
    setOilChanges((prev) => {
      const next = prev.filter((o) => o.id !== id);
      void saveJson(STORAGE_KEYS.oilChanges, next);
      return next;
    });
  }, []);

  const addVehicleExpense = useCallback(
    async (
      input: Omit<VehicleExpense, "id" | "createdAt">,
      opts?: AddVehicleExpenseOptions,
    ) => {
      const now = new Date().toISOString();
      const shouldCreateTx = opts?.createTransaction !== false;
      let txId: string | undefined;

      if (shouldCreateTx) {
        const tx = await addTransaction(
          {
            type: "expense",
            amount: input.amount,
            categoryId: "cat_transport",
            description: `Veículo: ${input.description}`,
            date: input.date,
            accountId: opts?.accountId,
            paymentMethod: opts?.paymentMethod,
          },
          opts?.accountId !== undefined ? { useDefaultAccount: false } : undefined,
        );
        txId = tx.id;
      }

      const ve: VehicleExpense = {
        ...input,
        id: "vex_" + genId(),
        transactionId: txId,
        createdAt: now,
        updatedAt: now,
      };

      setVehicleExpenses((prev) => {
        const next = [ve, ...prev];
        void saveJson(STORAGE_KEYS.vehicleExpenses, next);
        return next;
      });
      return ve;
    },
    [addTransaction],
  );

  const updateVehicleExpense = useCallback(
    async (
      id: string,
      patch: Partial<Omit<VehicleExpense, "id" | "createdAt">>,
      opts?: AddVehicleExpenseOptions,
    ) => {
      const current = expensesRef.current.find((e) => e.id === id);
      if (!current) return;

      const merged = { ...current, ...patch };
      let txId = current.transactionId;

      if (opts?.createTransaction === false && txId) {
        await removeTransaction(txId);
        txId = undefined;
      } else if (opts?.createTransaction === true && !txId) {
        const tx = await addTransaction(
          {
            type: "expense",
            amount: merged.amount,
            categoryId: "cat_transport",
            description: `Veículo: ${merged.description}`,
            date: merged.date,
            accountId: opts.accountId,
            paymentMethod: opts.paymentMethod,
          },
          opts.accountId !== undefined ? { useDefaultAccount: false } : undefined,
        );
        txId = tx.id;
      } else if (txId && updateTransaction) {
        await updateTransaction(txId, {
          amount: merged.amount,
          description: `Veículo: ${merged.description}`,
          date: merged.date,
          ...(opts?.accountId !== undefined ? { accountId: opts.accountId } : {}),
          ...(opts?.paymentMethod !== undefined ? { paymentMethod: opts.paymentMethod } : {}),
        });
      }

      const now = new Date().toISOString();
      setVehicleExpenses((prev) => {
        const next = prev.map((e) =>
          e.id === id ? { ...e, ...patch, transactionId: txId, updatedAt: now } : e,
        );
        void saveJson(STORAGE_KEYS.vehicleExpenses, next);
        return next;
      });
    },
    [addTransaction, removeTransaction, updateTransaction],
  );

  const removeVehicleExpense = useCallback(
    async (id: string) => {
      const target = expensesRef.current.find((v) => v.id === id);
      setVehicleExpenses((prev) => {
        const next = prev.filter((v) => v.id !== id);
        void saveJson(STORAGE_KEYS.vehicleExpenses, next);
        return next;
      });
      if (target?.transactionId) await removeTransaction(target.transactionId);
    },
    [removeTransaction],
  );

  // Métodos de limpeza e importação de estado
  const clearState = useCallback(async () => {
    setVehicles([]);
    setFuelings([]);
    setOilChanges([]);
    setVehicleExpenses([]);
    setVehicleReminders([]);
    await Promise.all([
      saveJson(STORAGE_KEYS.vehicles, []),
      saveJson(STORAGE_KEYS.fuelings, []),
      saveJson(STORAGE_KEYS.oilChanges, []),
      saveJson(STORAGE_KEYS.vehicleExpenses, []),
      saveJson(STORAGE_KEYS.vehicleReminders, []),
    ]);
  }, []);

  const importState = useCallback(
    async (data: {
      vehicles?: Vehicle[];
      fuelings?: Fueling[];
      oilChanges?: OilChange[];
      vehicleExpenses?: VehicleExpense[];
      vehicleReminders?: VehicleReminder[];
    }) => {
      if (data.vehicles) {
        setVehicles(data.vehicles);
        await saveJson(STORAGE_KEYS.vehicles, data.vehicles);
      }
      if (data.fuelings) {
        setFuelings(data.fuelings);
        await saveJson(STORAGE_KEYS.fuelings, data.fuelings);
      }
      if (data.oilChanges) {
        setOilChanges(data.oilChanges);
        await saveJson(STORAGE_KEYS.oilChanges, data.oilChanges);
      }
      if (data.vehicleExpenses) {
        setVehicleExpenses(data.vehicleExpenses);
        await saveJson(STORAGE_KEYS.vehicleExpenses, data.vehicleExpenses);
      }
      if (data.vehicleReminders) {
        setVehicleReminders(data.vehicleReminders);
        await saveJson(STORAGE_KEYS.vehicleReminders, data.vehicleReminders);
      }
    },
    [],
  );

  return useMemo(
    () => ({
      ready,
      vehicles,
      fuelings,
      oilChanges,
      vehicleExpenses,
      vehicleReminders,
      addVehicleReminder,
      updateVehicleReminder,
      removeVehicleReminder,
      addVehicle,
      updateVehicle,
      removeVehicle,
      addFueling,
      updateFueling,
      removeFueling,
      addOilChange,
      updateOilChange,
      removeOilChange,
      addVehicleExpense,
      updateVehicleExpense,
      removeVehicleExpense,
      clearState,
      importState,
    }),
    [
      ready,
      vehicles,
      fuelings,
      oilChanges,
      vehicleExpenses,
      vehicleReminders,
      addVehicleReminder,
      updateVehicleReminder,
      removeVehicleReminder,
      addVehicle,
      updateVehicle,
      removeVehicle,
      addFueling,
      updateFueling,
      removeFueling,
      addOilChange,
      updateOilChange,
      removeOilChange,
      addVehicleExpense,
      updateVehicleExpense,
      removeVehicleExpense,
      clearState,
      importState,
    ],
  );
}
