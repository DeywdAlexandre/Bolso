import type { BalanceSummary } from "./accounts";
import type {
  Account,
  CardImport,
  Category,
  CategoryBudget,
  Fueling,
  Goal,
  GoalDeposit,
  Loan,
  LoanContact,
  LoanPayment,
  OilChange,
  PaymentMethod,
  Recurring,
  Shift,
  ShiftRule,
  ShiftSwap,
  Transaction,
  Transfer,
  Vehicle,
  VehicleExpense,
  VehicleReminder,
} from "./types";
import { buildTransactionHandlers } from "./ai/handlers/transaction";
import { buildLoanHandlers } from "./ai/handlers/loan";
import { buildVehicleHandlers } from "./ai/handlers/vehicle";
import { buildGoalHandlers } from "./ai/handlers/goal";
import { buildShiftHandlers } from "./ai/handlers/shift";
import { buildShiftSwapHandlers } from "./ai/handlers/shiftSwap";
import { buildBudgetAndForecastHandlers } from "./ai/handlers/budget";
import { buildBriefingHandlers } from "./ai/handlers/briefing";
import { buildCardHandlers } from "./ai/handlers/card";

export { AI_TOOLS } from "./ai/toolDefinitions";
export { SYSTEM_PROMPT } from "./ai/systemPrompt";

/** Dados e ações do app que as ferramentas da IA podem usar. */
export type ToolDeps = {
  accounts: Account[];
  balances: BalanceSummary;
  addTransfer: (t: Omit<Transfer, "id" | "createdAt">) => Promise<Transfer>;
  transfers: Transfer[];
  cardImports?: CardImport[];
  defaultAccountId?: string;
  transactions: Transaction[];
  categories: Category[];
  recurring: Recurring[];
  addTransactionRaw: (t: Transaction) => Promise<void>;
  /** Cria a transação gerando id/createdAt e devolve o registro criado. */
  addTransaction: (t: Omit<Transaction, "id" | "createdAt">) => Promise<Transaction>;
  removeTransaction: (id: string) => Promise<void>;
  addRecurring: (r: Recurring) => Promise<void>;
  loanContacts: LoanContact[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  addLoanContact: (c: Omit<LoanContact, "id" | "createdAt">) => Promise<LoanContact>;
  addLoan: (l: Omit<Loan, "id" | "createdAt" | "status">) => Promise<Loan>;
  addLoanPayment: (p: Omit<LoanPayment, "id" | "createdAt">) => Promise<LoanPayment>;
  vehicles: Vehicle[];
  fuelings: Fueling[];
  oilChanges: OilChange[];
  vehicleReminders?: VehicleReminder[];
  addFueling: (f: Omit<Fueling, "id" | "createdAt">) => Promise<Fueling>;
  addOilChange: (o: Omit<OilChange, "id" | "createdAt">) => Promise<OilChange>;
  addVehicleReminder?: (r: Omit<VehicleReminder, "id" | "createdAt">) => Promise<VehicleReminder>;
  goals: Goal[];
  goalDeposits: GoalDeposit[];
  addGoal?: (g: Omit<Goal, "id" | "createdAt" | "currentAmount">) => Promise<Goal>;
  addGoalDeposit: (
    d: Omit<GoalDeposit, "id" | "createdAt" | "type"> & {
      type?: GoalDeposit["type"];
      createTransaction?: boolean;
      accountId?: string;
      paymentMethod?: PaymentMethod;
    },
  ) => Promise<GoalDeposit>;
  vehicleExpenses: VehicleExpense[];
  addVehicleExpense: (e: Omit<VehicleExpense, "id" | "createdAt">) => Promise<VehicleExpense>;
  shifts: Shift[];
  shiftRules: ShiftRule[];
  shiftSwaps?: ShiftSwap[];
  addShift: (s: Omit<Shift, "id" | "createdAt">) => Promise<Shift>;
  updateShift: (id: string, patch: Partial<Shift>) => Promise<void>;
  addShiftRule: (r: Omit<ShiftRule, "id" | "createdAt">) => Promise<ShiftRule>;
  generateShiftsFromRule: (ruleId: string, limitMonths?: number) => Promise<number>;
  addShiftSwap?: (s: Omit<ShiftSwap, "id" | "status" | "createdAt" | "updatedAt">) => Promise<ShiftSwap>;
  settleShiftSwap?: (id: string, settledDate?: string) => Promise<void>;
  budgets?: CategoryBudget[];
  upsertBudget?: (categoryId: string, monthlyLimit: number) => Promise<CategoryBudget>;
  removeBudget?: (categoryIdOrId: string) => Promise<void>;
};

export function buildToolHandlers(deps: ToolDeps) {
  const cardHandlers = buildCardHandlers({
    accounts: deps.accounts,
    categories: deps.categories,
    transactions: deps.transactions,
    transfers: deps.transfers,
  });

  const transactionHandlers = buildTransactionHandlers({
    cardSummaries: cardHandlers.summarizeCards,
    transactions: deps.transactions,
    categories: deps.categories,
    addTransaction: deps.addTransactionRaw,
    removeTransaction: deps.removeTransaction,
    addRecurring: deps.addRecurring,
    accounts: deps.accounts,
    balances: deps.balances,
    addTransfer: deps.addTransfer,
    defaultAccountId: deps.defaultAccountId,
  });

  const loanHandlers = buildLoanHandlers({
    loanContacts: deps.loanContacts,
    loans: deps.loans,
    loanPayments: deps.loanPayments,
    addLoanContact: deps.addLoanContact,
    addLoan: deps.addLoan,
    addLoanPayment: deps.addLoanPayment,
    addTransactionRaw: deps.addTransactionRaw,
    accounts: deps.accounts,
    defaultAccountId: deps.defaultAccountId,
  });

  const vehicleHandlers = buildVehicleHandlers({
    vehicles: deps.vehicles,
    fuelings: deps.fuelings,
    oilChanges: deps.oilChanges,
    vehicleExpenses: deps.vehicleExpenses,
    vehicleReminders: deps.vehicleReminders,
    addFueling: deps.addFueling,
    addOilChange: deps.addOilChange,
    addVehicleExpense: deps.addVehicleExpense,
    addVehicleReminder: deps.addVehicleReminder,
  });

  const goalHandlers = buildGoalHandlers({
    goals: deps.goals,
    goalDeposits: deps.goalDeposits,
    transactions: deps.transactions,
    accounts: deps.accounts,
    defaultAccountId: deps.defaultAccountId,
    addGoal: deps.addGoal,
    addGoalDeposit: deps.addGoalDeposit,
  });

  const shiftHandlers = buildShiftHandlers({
    shifts: deps.shifts,
    shiftRules: deps.shiftRules,
    addShift: deps.addShift,
    updateShift: deps.updateShift,
    addShiftRule: deps.addShiftRule,
    generateShiftsFromRule: deps.generateShiftsFromRule,
    addTransaction: deps.addTransaction,
    removeTransaction: deps.removeTransaction,
  });

  const shiftSwapHandlers = buildShiftSwapHandlers({
    shifts: deps.shifts,
    shiftSwaps: deps.shiftSwaps ?? [],
    addShiftSwap:
      deps.addShiftSwap ??
      (async () => {
        throw new Error("addShiftSwap não configurado");
      }),
    settleShiftSwap:
      deps.settleShiftSwap ??
      (async () => {
        throw new Error("settleShiftSwap não configurado");
      }),
  });

  const budgetAndForecastHandlers = buildBudgetAndForecastHandlers({
    budgets: deps.budgets ?? [],
    upsertBudget:
      deps.upsertBudget ??
      (async () => {
        throw new Error("upsertBudget não configurado");
      }),
    removeBudget:
      deps.removeBudget ??
      (async () => {
        throw new Error("removeBudget não configurado");
      }),
    transactions: deps.transactions,
    categories: deps.categories,
    accounts: deps.accounts,
    transfers: deps.transfers,
    cardImports: deps.cardImports,
    currentBalance: deps.balances.total,
    recurring: deps.recurring,
    shifts: deps.shifts,
    loans: deps.loans,
    loanPayments: deps.loanPayments,
  });

  const briefingHandlers = buildBriefingHandlers({
    shifts: deps.shifts,
    shiftSwaps: deps.shiftSwaps,
    recurring: deps.recurring,
    loans: deps.loans,
    loanPayments: deps.loanPayments,
    goals: deps.goals,
    goalDeposits: deps.goalDeposits,
    budgets: deps.budgets,
    transactions: deps.transactions,
    categories: deps.categories,
    accounts: deps.accounts,
    transfers: deps.transfers,
    cardImports: deps.cardImports,
    currentBalance: deps.balances.total,
    vehicles: deps.vehicles,
    fuelings: deps.fuelings,
    oilChanges: deps.oilChanges,
    vehicleExpenses: deps.vehicleExpenses,
    vehicleReminders: deps.vehicleReminders,
  });

  return {
    ...transactionHandlers,
    getCardInvoice: cardHandlers.getCardInvoice,
    ...loanHandlers,
    ...vehicleHandlers,
    ...goalHandlers,
    ...shiftHandlers,
    ...shiftSwapHandlers,
    ...budgetAndForecastHandlers,
    ...briefingHandlers,
  };
}
