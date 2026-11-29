import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { computeBalances, initialBalanceFor, preselectedAccountId, type BalanceSummary } from "@/lib/accounts";
import { BACKUP_VERSION, parseBackup } from "@/lib/backup";
import { useSettings } from "@/contexts/SettingsContext";
import { maybeAutoSnapshot, saveSnapshot } from "@/lib/snapshots";
import { saveJson, STORAGE_KEYS, loadJson } from "@/lib/storage";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import {
  cancelAllNotifications,
  getNotificationPermission,
  requestNotificationPermissions,
  syncNotifications,
} from "@/lib/notifications";
import { buildNotificationPlan } from "@/lib/notificationPlan";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  normalizeNotificationSettings,
  type NotificationSettings,
} from "@/lib/notificationSettings";
import type {
  Account,
  Transfer,
  CardImport,
  Category,
  CategoryBudget,
  Fueling,
  OilChange,
  Recurring,
  Transaction,
  Vehicle,
  VehicleExpense,
  VehicleReminder,
  LoanContact,
  Loan,
  LoanPayment,
  Goal,
  GoalDeposit,
  Shift,
  ShiftRule,
  ShiftSwap,
  ShiftTemplate,
} from "@/lib/types";

// Importação dos hooks de domínio
import { useAccountsState, type NewAccountInput } from "@/hooks/state/useAccountsState";
import { useTransactionsState } from "@/hooks/state/useTransactionsState";
import { useVehiclesState, type AddVehicleExpenseOptions } from "@/hooks/state/useVehiclesState";
import { useLoansState } from "@/hooks/state/useLoansState";
import { useGoalsState, type AddGoalDepositInput } from "@/hooks/state/useGoalsState";
import { useShiftsState } from "@/hooks/state/useShiftsState";
import { useBudgetsState } from "@/hooks/state/useBudgetsState";

type AppDataContextValue = {
  ready: boolean;
  userName: string;
  setUserName: (name: string) => Promise<void>;
  notificationSettings: NotificationSettings;
  setNotificationSettings: (patch: Partial<NotificationSettings>) => Promise<void>;
  transactions: Transaction[];
  recurring: Recurring[];
  categories: Category[];
  vehicles: Vehicle[];
  fuelings: Fueling[];
  oilChanges: OilChange[];
  vehicleExpenses: VehicleExpense[];
  vehicleReminders: VehicleReminder[];
  loanContacts: LoanContact[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  goals: Goal[];
  goalDeposits: GoalDeposit[];
  shifts: Shift[];
  shiftRules: ShiftRule[];
  shiftTemplates: ShiftTemplate[];
  shiftSwaps: ShiftSwap[];
  budgets: CategoryBudget[];
  accounts: Account[];
  transfers: Transfer[];
  addTransfer: (input: Omit<Transfer, "id" | "createdAt">) => Promise<Transfer>;
  updateTransfer: (id: string, patch: Partial<Omit<Transfer, "id" | "createdAt">>) => Promise<void>;
  removeTransfer: (id: string) => Promise<void>;
  cardImports: CardImport[];
  addCardImport: (input: Omit<CardImport, "id" | "createdAt">) => Promise<CardImport>;
  /** Desfaz uma importação de fatura: apaga os lançamentos criados por ela e o registro. */
  undoCardImport: (id: string) => Promise<void>;
  /** Saldos por conta, "Sem conta" e total (sem contas, é o saldo acumulado de sempre). */
  balances: BalanceSummary;

  addAccount: (input: NewAccountInput) => Promise<Account>;
  updateAccount: (id: string, patch: Partial<Omit<Account, "id" | "createdAt">>) => Promise<void>;
  /** Faz a conta mostrar exatamente `desired` hoje. */
  correctAccountBalance: (id: string, desired: number) => Promise<void>;
  /**
   * Cria um lançamento. Sem `accountId`, usa a conta padrão (lançamentos automáticos);
   * formulários manuais passam `useDefaultAccount: false` para respeitar "Sem conta".
   */
  addTransaction: (
    input: Omit<Transaction, "id" | "createdAt">,
    opts?: { useDefaultAccount?: boolean },
  ) => Promise<Transaction>;
  addTransactionRaw: (tx: Transaction) => Promise<void>;
  updateTransaction: (id: string, patch: Partial<Transaction>) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  addRecurring: (input: Omit<Recurring, "id" | "createdAt" | "active"> & { active?: boolean; isSubscription?: boolean; autoApply?: boolean }) => Promise<Recurring>;
  addRecurringRaw: (r: Recurring) => Promise<void>;
  updateRecurring: (id: string, patch: Partial<Recurring>) => Promise<void>;
  removeRecurring: (id: string) => Promise<void>;
  applyRecurring: (id: string) => Promise<void>;
  addCategory: (input: Omit<Category, "id">) => Promise<Category>;
  removeCategory: (id: string) => Promise<void>;
  addVehicle: (input: Omit<Vehicle, "id" | "createdAt">) => Promise<Vehicle>;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => Promise<void>;
  removeVehicle: (id: string) => Promise<void>;
  addFueling: (input: Omit<Fueling, "id" | "createdAt">) => Promise<Fueling>;
  updateFueling: (id: string, patch: Partial<Fueling>) => Promise<void>;
  removeFueling: (id: string) => Promise<void>;
  addOilChange: (input: Omit<OilChange, "id" | "createdAt">) => Promise<OilChange>;
  updateOilChange: (id: string, patch: Partial<OilChange>) => Promise<void>;
  removeOilChange: (id: string) => Promise<void>;
  addVehicleExpense: (input: Omit<VehicleExpense, "id" | "createdAt">, opts?: AddVehicleExpenseOptions) => Promise<VehicleExpense>;
  updateVehicleExpense: (id: string, patch: Partial<Omit<VehicleExpense, "id" | "createdAt">>, opts?: AddVehicleExpenseOptions) => Promise<void>;
  removeVehicleExpense: (id: string) => Promise<void>;
  addVehicleReminder: (input: Omit<VehicleReminder, "id" | "createdAt">) => Promise<VehicleReminder>;
  updateVehicleReminder: (id: string, patch: Partial<VehicleReminder>) => Promise<void>;
  removeVehicleReminder: (id: string) => Promise<void>;
  addLoanContact: (input: Omit<LoanContact, "id" | "createdAt">) => Promise<LoanContact>;
  updateLoanContact: (id: string, patch: Partial<LoanContact>) => Promise<void>;
  removeLoanContact: (id: string) => Promise<void>;
  addLoan: (input: Omit<Loan, "id" | "createdAt" | "status">) => Promise<Loan>;
  updateLoan: (id: string, patch: Partial<Loan>) => Promise<void>;
  removeLoan: (id: string) => Promise<void>;
  addLoanPayment: (input: Omit<LoanPayment, "id" | "createdAt">) => Promise<LoanPayment>;
  removeLoanPayment: (id: string) => Promise<void>;
  addGoal: (input: Omit<Goal, "id" | "createdAt" | "currentAmount">) => Promise<Goal>;
  updateGoal: (id: string, patch: Partial<Goal>) => Promise<void>;
  removeGoal: (id: string) => Promise<void>;
  addGoalDeposit: (input: AddGoalDepositInput) => Promise<GoalDeposit>;
  removeGoalDeposit: (depositId: string) => Promise<void>;
  
  // SHIFTS FUNCTIONS
  addShiftRule: (input: Omit<ShiftRule, "id" | "createdAt">) => Promise<ShiftRule>;
  updateShiftRule: (id: string, patch: Partial<ShiftRule>) => Promise<void>;
  removeShiftRule: (id: string) => Promise<void>;
  addShift: (input: Omit<Shift, "id" | "createdAt">) => Promise<Shift>;
  addShiftRaw: (shift: Shift) => Promise<void>;
  updateShift: (id: string, patch: Partial<Shift>) => Promise<void>;
  removeShift: (id: string) => Promise<void>;
  generateShiftsFromRule: (ruleId: string, limitMonths?: number) => Promise<number>;

  // SHIFT TEMPLATES FUNCTIONS
  addShiftTemplate: (input: Omit<ShiftTemplate, "id" | "createdAt" | "updatedAt">) => Promise<ShiftTemplate>;
  updateShiftTemplate: (id: string, patch: Partial<ShiftTemplate>) => Promise<void>;
  removeShiftTemplate: (id: string) => Promise<void>;

  // SHIFT SWAPS FUNCTIONS
  addShiftSwap: (input: Omit<ShiftSwap, "id" | "status" | "createdAt" | "updatedAt">) => Promise<ShiftSwap>;
  settleShiftSwap: (id: string, settledDate?: string) => Promise<void>;
  removeShiftSwap: (id: string) => Promise<void>;

  // BUDGETS FUNCTIONS
  upsertBudget: (categoryId: string, monthlyLimit: number) => Promise<CategoryBudget>;
  removeBudget: (categoryIdOrId: string) => Promise<void>;

  resetAll: () => Promise<void>;
  exportData: () => Promise<string>;
  importData: (json: string) => Promise<void>;
};


type BackupPayload = {
  transactions?: Transaction[];
  recurring?: Recurring[];
  categories?: Category[];
  vehicles?: Vehicle[];
  fuelings?: Fueling[];
  oilChanges?: OilChange[];
  vehicleExpenses?: VehicleExpense[];
  vehicleReminders?: VehicleReminder[];
  loanContacts?: LoanContact[];
  loans?: Loan[];
  loanPayments?: LoanPayment[];
  goals?: Goal[];
  goalDeposits?: GoalDeposit[];
  shifts?: Shift[];
  shiftRules?: ShiftRule[];
  shiftTemplates?: ShiftTemplate[];
  shiftSwaps?: ShiftSwap[];
  budgets?: CategoryBudget[];
  accounts?: Account[];
  transfers?: Transfer[];
  cardImports?: CardImport[];
  userName?: string;
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [userNameReady, setUserNameReady] = useState(false);
  const [userName, setUserNameState] = useState("");

  // Inicialização dos hooks específicos por domínio
  const { settings } = useSettings();
  const accountsState = useAccountsState();
  // Conta usada nos lançamentos automáticos; ignora conta arquivada/inexistente.
  const defaultAccountId = preselectedAccountId(accountsState.accounts, undefined, settings.defaultAccountId);

  const txState = useTransactionsState({ defaultAccountId });

  const addTransaction = useCallback(
    (input: Omit<Transaction, "id" | "createdAt">, opts?: { useDefaultAccount?: boolean }) => {
      const useDefault = opts?.useDefaultAccount !== false;
      return txState.addTransaction(
        useDefault && input.accountId === undefined ? { ...input, accountId: defaultAccountId } : input,
      );
    },
    [txState.addTransaction, defaultAccountId],
  );

  const undoCardImport = useCallback(
    async (id: string) => {
      await txState.removeTransactionsByImportId(id);
      await accountsState.removeCardImport(id);
    },
    [txState.removeTransactionsByImportId, accountsState.removeCardImport],
  );

  const vehState = useVehiclesState({
    addTransaction,
    updateTransaction: txState.updateTransaction,
    removeTransaction: txState.removeTransaction,
  });
  const loanState = useLoansState({
    removeTransaction: txState.removeTransaction,
  });
  const goalState = useGoalsState({
    addTransaction,
    removeTransaction: txState.removeTransaction,
  });
  const shiftState = useShiftsState();
  const budgetsState = useBudgetsState();

  // Carregamento do Nome do Usuário
  useEffect(() => {
    (async () => {
      const name = await loadJson<string>(STORAGE_KEYS.userName, "");
      setUserNameState(name);
      setUserNameReady(true);
    })();
  }, []);

  const setUserName = useCallback(async (name: string) => {
    setUserNameState(name);
    await saveJson(STORAGE_KEYS.userName, name);
  }, []);

  // Sinalizador pronto consolidado
  const ready = 
    txState.ready && 
    vehState.ready && 
    loanState.ready && 
    goalState.ready && 
    shiftState.ready && 
    budgetsState.ready &&
    accountsState.ready && 
    userNameReady;

  // Preferências de notificação (ficam só neste aparelho, fora do backup)
  const [notificationSettings, setNotificationSettingsState] = useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [notificationSettingsReady, setNotificationSettingsReady] = useState(false);
  useEffect(() => {
    (async () => {
      const raw = await loadJson<unknown>(STORAGE_KEYS.notificationSettings, null);
      setNotificationSettingsState(normalizeNotificationSettings(raw));
      setNotificationSettingsReady(true);
    })();
  }, []);
  const setNotificationSettings = useCallback(async (patch: Partial<NotificationSettings>) => {
    setNotificationSettingsState((prev) => {
      const next = normalizeNotificationSettings({ ...prev, ...patch, categories: { ...prev.categories, ...patch.categories } });
      void saveJson(STORAGE_KEYS.notificationSettings, next);
      return next;
    });
  }, []);

  // Ao voltar para o app, o plano é refeito (avisos de atraso e a janela de 60 dias acompanham o dia de hoje)
  const [resumeTick, setResumeTick] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setResumeTick((t) => t + 1);
    });
    return () => sub.remove();
  }, []);

  // Se a tarefa em segundo plano gravou dados enquanto o app estava minimizado, recarrega
  // o estado em memória ao voltar — senão a próxima gravação sobrescreveria esses dados.
  const bgSeenRef = useRef<string | null>(null);
  const reloadTx = txState.reloadFromStorage;
  const reloadGoals = goalState.reloadFromStorage;
  useEffect(() => {
    if (Platform.OS === "web") return;
    void loadJson<string | null>(STORAGE_KEYS.bgSyncAt, null).then((v) => {
      if (bgSeenRef.current === null) bgSeenRef.current = v ?? "";
    });
  }, []);
  useEffect(() => {
    if (resumeTick === 0 || !ready || Platform.OS === "web") return;
    (async () => {
      const stamp = (await loadJson<string | null>(STORAGE_KEYS.bgSyncAt, null)) ?? "";
      if (stamp === bgSeenRef.current) return;
      bgSeenRef.current = stamp;
      await Promise.all([reloadTx(), reloadGoals()]);
    })();
  }, [resumeTick, ready, reloadTx, reloadGoals]);

  // Agendamento das notificações: tudo calculado em lib/notificationPlan.ts
  useEffect(() => {
    if (!ready || !notificationSettingsReady || Platform.OS === "web") return;

    (async () => {
      if (!notificationSettings.enabled) {
        await cancelAllNotifications();
        return;
      }
      const status = await getNotificationPermission();
      const granted = status === "granted" || (status === "undetermined" && (await requestNotificationPermissions()));
      if (!granted) return;

      const plan = buildNotificationPlan(
        {
          loans: loanState.loans,
          loanPayments: loanState.loanPayments,
          loanContacts: loanState.loanContacts,
          recurring: txState.recurring,
          vehicles: vehState.vehicles,
          fuelings: vehState.fuelings,
          oilChanges: vehState.oilChanges,
          vehicleExpenses: vehState.vehicleExpenses,
          vehicleReminders: vehState.vehicleReminders,
          shifts: shiftState.shifts,
          accounts: accountsState.accounts,
          budgets: budgetsState.budgets,
          transactions: txState.transactions,
          categories: txState.categories,
        },
        notificationSettings,
      );
      await syncNotifications(plan);
    })();
  }, [
    ready, notificationSettingsReady, notificationSettings, resumeTick,
    loanState.loans, loanState.loanPayments, loanState.loanContacts,
    txState.recurring, txState.transactions, txState.categories,
    vehState.vehicles, vehState.fuelings, vehState.oilChanges, vehState.vehicleExpenses, vehState.vehicleReminders,
    shiftState.shifts, accountsState.accounts, budgetsState.budgets,
  ]);

  const resetAll = useCallback(async () => {
    await Promise.all([
      txState.clearState(),
      accountsState.clearState(),
      vehState.clearState(),
      loanState.clearState(),
      goalState.clearState(),
      shiftState.clearState(),
      budgetsState.clearState(),
      saveJson(STORAGE_KEYS.userName, ""),
    ]);
    setUserNameState("");
  }, [accountsState.clearState, txState.clearState, vehState.clearState, loanState.clearState, goalState.clearState, shiftState.clearState, budgetsState.clearState]);

  const exportData = useCallback(async () => {
    const payload = {
      version: BACKUP_VERSION,
      generated_at: new Date().toISOString(),
      app: "Prisma",
      payload: {
        transactions: txState.transactions,
        recurring: txState.recurring,
        categories: txState.categories,
        vehicles: vehState.vehicles,
        fuelings: vehState.fuelings,
        oilChanges: vehState.oilChanges,
        loanContacts: loanState.loanContacts,
        loans: loanState.loans,
        loanPayments: loanState.loanPayments,
        goals: goalState.goals,
        goalDeposits: goalState.goalDeposits,
        vehicleExpenses: vehState.vehicleExpenses,
        vehicleReminders: vehState.vehicleReminders,
        userName,
        shifts: shiftState.shifts,
        shiftRules: shiftState.shiftRules,
        shiftTemplates: shiftState.shiftTemplates,
        shiftSwaps: shiftState.shiftSwaps,
        budgets: budgetsState.budgets,
        accounts: accountsState.accounts,
        transfers: accountsState.transfers,
        cardImports: accountsState.cardImports,
      }
    };
    return JSON.stringify(payload);
  }, [
    txState.transactions, txState.recurring, txState.categories,
    vehState.vehicles, vehState.fuelings, vehState.oilChanges, vehState.vehicleExpenses, vehState.vehicleReminders,
    loanState.loanContacts, loanState.loans, loanState.loanPayments,
    goalState.goals, goalState.goalDeposits, userName,
    shiftState.shifts, shiftState.shiftRules, shiftState.shiftTemplates, shiftState.shiftSwaps,
    budgetsState.budgets, accountsState.accounts, accountsState.transfers, accountsState.cardImports
  ]);

  // Cópia local automática semanal (as 3 mais recentes ficam em AsyncStorage).
  const exportDataRef = useRef(exportData);
  exportDataRef.current = exportData;
  useEffect(() => {
    if (!ready) return;
    void maybeAutoSnapshot(() => exportDataRef.current()).catch(() => {});
  }, [ready]);

  const importData = useCallback(async (json: string) => {
    try {
      // Valida tudo antes de gravar e guarda uma cópia do estado atual para desfazer.
      const data = parseBackup(json);
      await saveSnapshot(await exportData(), "before_import");

      // Os registros já foram validados (ids e listas); os demais campos seguem os tipos do app.
      const p = data.payload as unknown as BackupPayload;
      
      await Promise.all([
        txState.importState({
          transactions: p.transactions,
          recurring: p.recurring,
          categories: p.categories,
        }),
        vehState.importState({
          vehicles: p.vehicles,
          fuelings: p.fuelings,
          oilChanges: p.oilChanges,
          vehicleExpenses: p.vehicleExpenses,
          vehicleReminders: p.vehicleReminders,
        }),
        loanState.importState({
          loanContacts: p.loanContacts,
          loans: p.loans,
          loanPayments: p.loanPayments,
        }),
        goalState.importState({
          goals: p.goals,
          goalDeposits: p.goalDeposits,
        }),
        shiftState.importState({
          shifts: p.shifts,
          shiftRules: p.shiftRules,
          shiftTemplates: p.shiftTemplates,
          shiftSwaps: p.shiftSwaps,
        }),
        budgetsState.importState({ budgets: p.budgets }),
        accountsState.importState({ accounts: p.accounts, transfers: p.transfers, cardImports: p.cardImports }),
        saveJson(STORAGE_KEYS.userName, p.userName || ""),
      ]);
      setUserNameState(p.userName || "");
    } catch (err) {
      console.error("Erro ao importar backup:", err);
      throw err;
    }
  }, [exportData, accountsState.importState, txState.importState, vehState.importState, loanState.importState, goalState.importState, shiftState.importState, budgetsState.importState]);

  const balances = useMemo(
    () => computeBalances(accountsState.accounts, txState.transactions, accountsState.transfers),
    [accountsState.accounts, txState.transactions, accountsState.transfers],
  );

  const correctAccountBalance = useCallback(
    async (id: string, desired: number) => {
      const account = accountsState.accounts.find((a) => a.id === id);
      if (!account) return;
      await accountsState.updateAccount(id, {
        initialBalance: initialBalanceFor(account, txState.transactions, desired, accountsState.transfers),
      });
    },
    [accountsState.accounts, accountsState.transfers, accountsState.updateAccount, txState.transactions],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      ready,
      userName,
      setUserName,
      notificationSettings,
      setNotificationSettings,
      // Transações
      transactions: txState.transactions,
      recurring: txState.recurring,
      categories: txState.categories,
      addTransaction,
      accounts: accountsState.accounts,
      transfers: accountsState.transfers,
      addTransfer: accountsState.addTransfer,
      updateTransfer: accountsState.updateTransfer,
      removeTransfer: accountsState.removeTransfer,
      cardImports: accountsState.cardImports,
      addCardImport: accountsState.addCardImport,
      undoCardImport,
      balances,
      addAccount: accountsState.addAccount,
      updateAccount: accountsState.updateAccount,
      correctAccountBalance,
      addTransactionRaw: txState.addTransactionRaw,
      updateTransaction: txState.updateTransaction,
      removeTransaction: txState.removeTransaction,
      addRecurring: txState.addRecurring,
      addRecurringRaw: txState.addRecurringRaw,
      updateRecurring: txState.updateRecurring,
      removeRecurring: txState.removeRecurring,
      applyRecurring: txState.applyRecurring,
      addCategory: txState.addCategory,
      removeCategory: txState.removeCategory,
      // Veículos
      vehicles: vehState.vehicles,
      fuelings: vehState.fuelings,
      oilChanges: vehState.oilChanges,
      vehicleExpenses: vehState.vehicleExpenses,
      vehicleReminders: vehState.vehicleReminders,
      addVehicleReminder: vehState.addVehicleReminder,
      updateVehicleReminder: vehState.updateVehicleReminder,
      removeVehicleReminder: vehState.removeVehicleReminder,
      addVehicle: vehState.addVehicle,
      updateVehicle: vehState.updateVehicle,
      removeVehicle: vehState.removeVehicle,
      addFueling: vehState.addFueling,
      updateFueling: vehState.updateFueling,
      removeFueling: vehState.removeFueling,
      addOilChange: vehState.addOilChange,
      updateOilChange: vehState.updateOilChange,
      removeOilChange: vehState.removeOilChange,
      addVehicleExpense: vehState.addVehicleExpense,
      updateVehicleExpense: vehState.updateVehicleExpense,
      removeVehicleExpense: vehState.removeVehicleExpense,
      // Empréstimos
      loanContacts: loanState.loanContacts,
      loans: loanState.loans,
      loanPayments: loanState.loanPayments,
      addLoanContact: loanState.addLoanContact,
      updateLoanContact: loanState.updateLoanContact,
      removeLoanContact: loanState.removeLoanContact,
      addLoan: loanState.addLoan,
      updateLoan: loanState.updateLoan,
      removeLoan: loanState.removeLoan,
      addLoanPayment: loanState.addLoanPayment,
      removeLoanPayment: loanState.removeLoanPayment,
      // Metas
      goals: goalState.goals,
      goalDeposits: goalState.goalDeposits,
      addGoal: goalState.addGoal,
      updateGoal: goalState.updateGoal,
      removeGoal: goalState.removeGoal,
      addGoalDeposit: goalState.addGoalDeposit,
      removeGoalDeposit: goalState.removeGoalDeposit,
      // Plantões
      shifts: shiftState.shifts,
      shiftRules: shiftState.shiftRules,
      shiftTemplates: shiftState.shiftTemplates,
      shiftSwaps: shiftState.shiftSwaps,
      addShiftRule: shiftState.addShiftRule,
      updateShiftRule: shiftState.updateShiftRule,
      removeShiftRule: shiftState.removeShiftRule,
      addShift: shiftState.addShift,
      addShiftRaw: shiftState.addShiftRaw,
      updateShift: shiftState.updateShift,
      removeShift: shiftState.removeShift,
      generateShiftsFromRule: shiftState.generateShiftsFromRule,
      addShiftTemplate: shiftState.addShiftTemplate,
      updateShiftTemplate: shiftState.updateShiftTemplate,
      removeShiftTemplate: shiftState.removeShiftTemplate,
      addShiftSwap: shiftState.addShiftSwap,
      settleShiftSwap: shiftState.settleShiftSwap,
      removeShiftSwap: shiftState.removeShiftSwap,
      // Orçamentos
      budgets: budgetsState.budgets,
      upsertBudget: budgetsState.upsertBudget,
      removeBudget: budgetsState.removeBudget,
      // Backup & Reset
      resetAll,
      exportData,
      importData,
    }),
    [
      ready, userName, setUserName, notificationSettings, setNotificationSettings,
      txState, vehState, loanState, goalState, shiftState, budgetsState, accountsState,
      addTransaction, undoCardImport, balances, correctAccountBalance,
      resetAll, exportData, importData
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used within AppDataProvider");
  return ctx;
}
