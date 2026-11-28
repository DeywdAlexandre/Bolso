import type { BalanceSummary } from "./accounts";
import type {
  Account,
  AccountKind,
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
  ShiftTemplate,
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
export { SYSTEM_PROMPT, buildSystemPrompt } from "./ai/systemPrompt";

/** Dados e ações do app que as ferramentas da IA podem usar. */
export type ToolDeps = {
  accounts: Account[];
  balances: BalanceSummary;
  addAccount?: (input: {
    name: string;
    kind: AccountKind;
    color: string;
    balance: number;
    closingDay?: number;
    dueDay?: number;
    creditLimit?: number;
  }) => Promise<Account>;
  correctAccountBalance?: (id: string, desired: number) => Promise<void>;
  addTransfer: (t: Omit<Transfer, "id" | "createdAt">) => Promise<Transfer>;
  transfers: Transfer[];
  cardImports?: CardImport[];
  defaultAccountId?: string;
  pixKey?: string;
  transactions: Transaction[];
  categories: Category[];
  addCategory?: (input: Omit<Category, "id">) => Promise<Category>;
  recurring: Recurring[];
  addTransactionRaw: (t: Transaction) => Promise<void>;
  /** Cria a transação gerando id/createdAt e devolve o registro criado. */
  addTransaction: (t: Omit<Transaction, "id" | "createdAt">) => Promise<Transaction>;
  updateTransaction?: (id: string, patch: Partial<Transaction>) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  addRecurring: (r: Recurring) => Promise<void>;
  updateRecurring?: (id: string, patch: Partial<Recurring>) => Promise<void>;
  removeRecurring?: (id: string) => Promise<void>;
  applyRecurring?: (id: string) => Promise<void>;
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
  addVehicle?: (v: Omit<Vehicle, "id" | "createdAt">) => Promise<Vehicle>;
  addFueling: (f: Omit<Fueling, "id" | "createdAt">) => Promise<Fueling>;
  addOilChange: (o: Omit<OilChange, "id" | "createdAt">) => Promise<OilChange>;
  addVehicleReminder?: (r: Omit<VehicleReminder, "id" | "createdAt">) => Promise<VehicleReminder>;
  updateVehicleReminder?: (id: string, patch: Partial<VehicleReminder>) => Promise<void>;
  goals: Goal[];
  goalDeposits: GoalDeposit[];
  addGoal?: (g: Omit<Goal, "id" | "createdAt" | "currentAmount">) => Promise<Goal>;
  updateGoal?: (id: string, patch: Partial<Goal>) => Promise<void>;
  removeGoal?: (id: string) => Promise<void>;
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
  shiftTemplates?: ShiftTemplate[];
  shiftSwaps?: ShiftSwap[];
  addShift: (s: Omit<Shift, "id" | "createdAt">) => Promise<Shift>;
  updateShift: (id: string, patch: Partial<Shift>) => Promise<void>;
  removeShift?: (id: string) => Promise<void>;
  addShiftRule: (r: Omit<ShiftRule, "id" | "createdAt">) => Promise<ShiftRule>;
  removeShiftRule?: (id: string) => Promise<void>;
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
    recurring: deps.recurring,
    addTransaction: deps.addTransactionRaw,
    updateTransaction: deps.updateTransaction,
    removeTransaction: deps.removeTransaction,
    addRecurring: deps.addRecurring,
    updateRecurring: deps.updateRecurring,
    removeRecurring: deps.removeRecurring,
    applyRecurring: deps.applyRecurring,
    addAccount: deps.addAccount,
    correctAccountBalance: deps.correctAccountBalance,
    addCategory: deps.addCategory,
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
    pixKey: deps.pixKey,
  });

  const vehicleHandlers = buildVehicleHandlers({
    vehicles: deps.vehicles,
    fuelings: deps.fuelings,
    oilChanges: deps.oilChanges,
    vehicleExpenses: deps.vehicleExpenses,
    vehicleReminders: deps.vehicleReminders,
    accounts: deps.accounts,
    categories: deps.categories,
    defaultAccountId: deps.defaultAccountId,
    addTransaction: deps.addTransaction,
    addVehicle: deps.addVehicle,
    addFueling: deps.addFueling,
    addOilChange: deps.addOilChange,
    addVehicleExpense: deps.addVehicleExpense,
    addVehicleReminder: deps.addVehicleReminder,
    updateVehicleReminder: deps.updateVehicleReminder,
  });

  const goalHandlers = buildGoalHandlers({
    goals: deps.goals,
    goalDeposits: deps.goalDeposits,
    transactions: deps.transactions,
    accounts: deps.accounts,
    defaultAccountId: deps.defaultAccountId,
    addGoal: deps.addGoal,
    updateGoal: deps.updateGoal,
    removeGoal: deps.removeGoal,
    addGoalDeposit: deps.addGoalDeposit,
  });

  const shiftHandlers = buildShiftHandlers({
    shifts: deps.shifts,
    shiftRules: deps.shiftRules,
    shiftTemplates: deps.shiftTemplates,
    accounts: deps.accounts,
    defaultAccountId: deps.defaultAccountId,
    addShift: deps.addShift,
    updateShift: deps.updateShift,
    removeShift: deps.removeShift,
    addShiftRule: deps.addShiftRule,
    removeShiftRule: deps.removeShiftRule,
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
    loanContacts: deps.loanContacts,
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

export type ToolHandlers = ReturnType<typeof buildToolHandlers>;

/** Mapa centralizado de dispatch entre o nome da tool em AI_TOOLS e o handler correspondente. */
export const TOOL_DISPATCH: Record<
  string,
  (handlers: ToolHandlers, args: Record<string, unknown>) => Promise<unknown>
> = {
  add_transaction: (h, a) => h.addTransaction(a as Parameters<ToolHandlers["addTransaction"]>[0]),
  update_transaction: (h, a) => h.updateTransaction(a as Parameters<ToolHandlers["updateTransaction"]>[0]),
  delete_transaction: (h, a) => h.deleteTransaction(a as Parameters<ToolHandlers["deleteTransaction"]>[0]),
  list_transactions: (h, a) => h.listTransactions(a as Parameters<ToolHandlers["listTransactions"]>[0]),
  get_summary: (h, a) => h.getSummary(a as Parameters<ToolHandlers["getSummary"]>[0]),
  get_spending_analysis: (h, a) => h.getSpendingAnalysis(a as Parameters<ToolHandlers["getSpendingAnalysis"]>[0]),
  get_categories: (h) => h.getCategories(),
  add_category: (h, a) => h.addCategory(a as Parameters<ToolHandlers["addCategory"]>[0]),
  list_recurring: (h) => h.listRecurring(),
  add_recurring: (h, a) => h.addRecurring(a as Parameters<ToolHandlers["addRecurring"]>[0]),
  apply_recurring: (h, a) => h.applyRecurring(a as Parameters<ToolHandlers["applyRecurring"]>[0]),
  manage_recurring: (h, a) => h.manageRecurring(a as Parameters<ToolHandlers["manageRecurring"]>[0]),
  list_accounts: (h) => h.listAccounts(),
  add_account: (h, a) => h.addAccount(a as Parameters<ToolHandlers["addAccount"]>[0]),
  correct_account_balance: (h, a) => h.correctAccountBalance(a as Parameters<ToolHandlers["correctAccountBalance"]>[0]),
  get_card_invoice: (h, a) => h.getCardInvoice(a as Parameters<ToolHandlers["getCardInvoice"]>[0]),
  transfer_between_accounts: (h, a) => h.transferBetweenAccounts(a as Parameters<ToolHandlers["transferBetweenAccounts"]>[0]),
  add_loan_contact: (h, a) => h.addLoanContact(a as Parameters<ToolHandlers["addLoanContact"]>[0]),
  list_loan_contacts: (h) => h.listLoanContacts(),
  add_loan: (h, a) => h.addLoan(a as Parameters<ToolHandlers["addLoan"]>[0]),
  list_loans: (h, a) => h.listLoans(a as Parameters<ToolHandlers["listLoans"]>[0]),
  add_loan_payment: (h, a) => h.addLoanPayment(a as Parameters<ToolHandlers["addLoanPayment"]>[0]),
  send_loan_message: (h, a) => h.sendLoanMessage(a as Parameters<ToolHandlers["sendLoanMessage"]>[0]),
  generate_loan_report: (h, a) => h.generateLoanReport(a as Parameters<ToolHandlers["generateLoanReport"]>[0]),
  list_vehicles: (h) => h.listVehicles(),
  add_vehicle: (h, a) => h.addVehicle(a as Parameters<ToolHandlers["addVehicle"]>[0]),
  add_fueling: (h, a) => h.addFueling(a as Parameters<ToolHandlers["addFueling"]>[0]),
  add_oil_change: (h, a) => h.addOilChange(a as Parameters<ToolHandlers["addOilChange"]>[0]),
  get_vehicle_stats: (h, a) => h.getVehicleStats(a as Parameters<ToolHandlers["getVehicleStats"]>[0]),
  add_vehicle_expense: (h, a) => h.addVehicleExpense(a as Parameters<ToolHandlers["addVehicleExpense"]>[0]),
  list_vehicle_reminders: (h, a) => h.listVehicleReminders(a as Parameters<ToolHandlers["listVehicleReminders"]>[0]),
  add_vehicle_reminder: (h, a) => h.addVehicleReminder(a as Parameters<ToolHandlers["addVehicleReminder"]>[0]),
  complete_vehicle_reminder: (h, a) => h.completeVehicleReminder(a as Parameters<ToolHandlers["completeVehicleReminder"]>[0]),
  list_goals: (h) => h.listGoals(),
  add_goal_deposit: (h, a) => h.addGoalDeposit(a as Parameters<ToolHandlers["addGoalDeposit"]>[0]),
  create_goal: (h, a) => h.createGoal(a as Parameters<ToolHandlers["createGoal"]>[0]),
  update_goal: (h, a) => h.updateGoal(a as Parameters<ToolHandlers["updateGoal"]>[0]),
  delete_goal: (h, a) => h.deleteGoal(a as Parameters<ToolHandlers["deleteGoal"]>[0]),
  simulate_goal: (h, a) => h.simulateGoal(a as Parameters<ToolHandlers["simulateGoal"]>[0]),
  list_shifts: (h, a) => h.list_shifts(a as Parameters<ToolHandlers["list_shifts"]>[0]),
  get_shift_insights: (h, a) => h.get_shift_insights(a as Parameters<ToolHandlers["get_shift_insights"]>[0]),
  list_shift_rules: (h) => h.list_shift_rules(),
  manage_shift_rule: (h, a) => h.manage_shift_rule(a as Parameters<ToolHandlers["manage_shift_rule"]>[0]),
  add_shift_rule: (h, a) => h.add_shift_rule(a as Parameters<ToolHandlers["add_shift_rule"]>[0]),
  add_shift_single: (h, a) => h.add_shift_single(a as Parameters<ToolHandlers["add_shift_single"]>[0]),
  update_shift: (h, a) => h.update_shift(a as Parameters<ToolHandlers["update_shift"]>[0]),
  remove_shift: (h, a) => h.remove_shift(a as Parameters<ToolHandlers["remove_shift"]>[0]),
  toggle_shift_paid: (h, a) => h.toggle_shift_paid(a as Parameters<ToolHandlers["toggle_shift_paid"]>[0]),
  receive_shifts_batch: (h, a) => h.receive_shifts_batch(a as Parameters<ToolHandlers["receive_shifts_batch"]>[0]),
  get_morning_briefing: (h) => h.get_morning_briefing(),
  list_budgets: (h, a) => h.listBudgets(a as Parameters<ToolHandlers["listBudgets"]>[0]),
  set_budget: (h, a) => h.setBudget(a as Parameters<ToolHandlers["setBudget"]>[0]),
  remove_budget: (h, a) => h.removeBudget(a as Parameters<ToolHandlers["removeBudget"]>[0]),
  get_cashflow_forecast: (h, a) => h.getCashflowForecast(a as Parameters<ToolHandlers["getCashflowForecast"]>[0]),
  list_shift_swaps: (h) => h.listShiftSwaps(),
  add_shift_swap: (h, a) => h.addShiftSwap(a as Parameters<ToolHandlers["addShiftSwap"]>[0]),
  settle_shift_swap: (h, a) => h.settleShiftSwap(a as Parameters<ToolHandlers["settleShiftSwap"]>[0]),
};

export async function executeToolCall(
  name: string,
  rawArgs: string | Record<string, unknown> | undefined,
  handlers: ToolHandlers,
): Promise<unknown> {
  let args: Record<string, unknown> = {};
  if (typeof rawArgs === "string") {
    try {
      args = rawArgs ? JSON.parse(rawArgs) : {};
    } catch {
      return { ok: false, error: "Argumentos JSON inválidos" };
    }
  } else if (rawArgs && typeof rawArgs === "object") {
    args = rawArgs;
  }

  const fn = TOOL_DISPATCH[name];
  if (!fn) {
    return { ok: false, error: `Ferramenta desconhecida: ${name}` };
  }
  try {
    return await fn(handlers, args);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Erro" };
  }
}
