import { describe, expect, it, vi } from "vitest";

vi.mock("../reports", () => ({ generateLoanReport: async () => {} }));

import { AI_TOOLS, buildSystemPrompt, buildToolHandlers, executeToolCall, TOOL_DISPATCH, type ToolDeps } from "../aiTools";
import { computeBalances } from "../accounts";
import type { Account, Category, Goal, Loan, LoanContact, LoanPayment, Recurring, Shift, ShiftRule, Transaction, Vehicle, VehicleReminder } from "../types";

const categories: Category[] = [
  { id: "cat_food", name: "Alimentação", type: "expense", icon: "coffee", color: "#f97316" },
  { id: "cat_transport", name: "Transporte", type: "expense", icon: "truck", color: "#3b82f6" },
  { id: "cat_salary", name: "Salário", type: "income", icon: "dollar-sign", color: "#22c55e" },
];

const accounts: Account[] = [
  { id: "acc_nu", name: "Nubank", kind: "bank", color: "#8B5CF6", initialBalance: 1000, balanceDate: "2026-01-01", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
];

function makeDeps(overrides: Partial<ToolDeps> = {}): ToolDeps {
  const txs: Transaction[] = overrides.transactions ?? [];
  const accs = overrides.accounts ?? accounts;
  return {
    accounts: accs,
    balances: computeBalances(accs, txs, []),
    transfers: [],
    transactions: txs,
    categories,
    recurring: [],
    loanContacts: [],
    loans: [],
    loanPayments: [],
    vehicles: [],
    fuelings: [],
    oilChanges: [],
    vehicleExpenses: [],
    vehicleReminders: [],
    goals: [],
    goalDeposits: [],
    shifts: [],
    shiftRules: [],
    shiftTemplates: [],
    shiftSwaps: [],
    budgets: [],
    defaultAccountId: "acc_nu",
    pixKey: "deywd@pix.com",
    addAccount: vi.fn(async (input) => ({
      id: "acc_new",
      name: input.name,
      kind: input.kind,
      color: input.color,
      initialBalance: input.balance,
      balanceDate: "2026-11-28",
      closingDay: input.closingDay,
      dueDay: input.dueDay,
      creditLimit: input.creditLimit,
      createdAt: "2026-11-28",
      updatedAt: "2026-11-28",
    })),
    correctAccountBalance: vi.fn(async () => undefined),
    addTransfer: vi.fn(async (t) => ({ ...t, id: "tr1", createdAt: "2026-11-28" })),
    addCategory: vi.fn(async (c) => ({ ...c, id: "cat_new" })),
    addTransactionRaw: vi.fn(async () => undefined),
    addTransaction: vi.fn(async (t) => ({ ...t, id: "tx_new", createdAt: "2026-11-28" })),
    updateTransaction: vi.fn(async () => undefined),
    removeTransaction: vi.fn(async () => undefined),
    addRecurring: vi.fn(async () => undefined),
    updateRecurring: vi.fn(async () => undefined),
    removeRecurring: vi.fn(async () => undefined),
    applyRecurring: vi.fn(async () => undefined),
    addLoanContact: vi.fn(async (c) => ({ ...c, id: "lc_new", createdAt: "2026-11-28" })),
    addLoan: vi.fn(async (l) => ({ ...l, id: "l_new", status: "active", createdAt: "2026-11-28" })),
    addLoanPayment: vi.fn(async (p) => ({ ...p, id: "lp_new", createdAt: "2026-11-28" })),
    addVehicle: vi.fn(async (v) => ({ ...v, id: "v_new", createdAt: "2026-11-28" })),
    addFueling: vi.fn(async (f) => ({ ...f, id: "f_new", createdAt: "2026-11-28" })),
    addOilChange: vi.fn(async (o) => ({ ...o, id: "o_new", createdAt: "2026-11-28" })),
    addVehicleExpense: vi.fn(async (e) => ({ ...e, id: "ve_new", createdAt: "2026-11-28" })),
    addVehicleReminder: vi.fn(async (r) => ({ ...r, id: "vr_new", createdAt: "2026-11-28" })),
    updateVehicleReminder: vi.fn(async () => undefined),
    addGoal: vi.fn(async (g) => ({ ...g, id: "g_new", currentAmount: 0, createdAt: "2026-11-28" })),
    updateGoal: vi.fn(async () => undefined),
    removeGoal: vi.fn(async () => undefined),
    addGoalDeposit: vi.fn(async (d) => ({ ...d, id: "gd_new", type: d.type ?? "deposit", createdAt: "2026-11-28" })),
    addShift: vi.fn(async (s) => ({ ...s, id: "s_new", createdAt: "2026-11-28" })),
    updateShift: vi.fn(async () => undefined),
    removeShift: vi.fn(async () => undefined),
    addShiftRule: vi.fn(async (r) => ({ ...r, id: "sr_new", createdAt: "2026-11-28" })),
    removeShiftRule: vi.fn(async () => undefined),
    generateShiftsFromRule: vi.fn(async () => 12),
    addShiftSwap: vi.fn(async (s) => ({ ...s, id: "sw_new", status: "pending", createdAt: "2026-11-28", updatedAt: "2026-11-28" })),
    settleShiftSwap: vi.fn(async () => undefined),
    upsertBudget: vi.fn(async (categoryId, monthlyLimit) => ({ id: "b_new", categoryId, monthlyLimit, createdAt: "2026-11-28", updatedAt: "2026-11-28" })),
    removeBudget: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe("Finn AI 100% App Coverage", () => {
  it("mantém paridade exata 1-para-1 entre AI_TOOLS e TOOL_DISPATCH (sem tools esquecidas)", () => {
    const definedNames = AI_TOOLS.map((t) => t.function.name).sort();
    const dispatchedNames = Object.keys(TOOL_DISPATCH).sort();

    // Sem duplicatas em AI_TOOLS
    expect(new Set(definedNames).size).toBe(definedNames.length);
    // Exatamente o mesmo conjunto
    expect(definedNames).toEqual(dispatchedNames);
    expect(definedNames).toContain("add_loan");
    expect(definedNames).toContain("list_recurring");
    expect(definedNames).toContain("get_spending_analysis");
    expect(definedNames).toContain("send_loan_message");
  });

  it("buildSystemPrompt injeta data atual, dia da semana, nome do usuário e status da chave Pix", () => {
    const prompt = buildSystemPrompt({
      now: new Date(2026, 10, 28, 10, 0, 0),
      userName: "Deywd",
      hasPixKey: true,
    });
    expect(prompt).toContain("2026-11-28");
    expect(prompt).toContain("Sábado");
    expect(prompt).toContain("Deywd");
    expect(prompt).toContain("sim");
  });

  it("edita transações, cria contas/categorias, concilia saldo e gera análise de gastos", async () => {
    const txs: Transaction[] = [
      { id: "tx1", type: "expense", amount: 50, categoryId: "cat_food", description: "Almoço", date: "2026-11-10T12:00:00.000Z", accountId: "acc_nu", createdAt: "2026-11-10" },
      { id: "tx2", type: "expense", amount: 100, categoryId: "cat_food", description: "Mercado", date: "2026-10-10T12:00:00.000Z", accountId: "acc_nu", createdAt: "2026-10-10" },
    ];
    const deps = makeDeps({ transactions: txs });
    const h = buildToolHandlers(deps);

    const upd = (await executeToolCall("update_transaction", { searchDescription: "Almoço", amount: 65 }, h)) as { ok: boolean };
    expect(upd.ok).toBe(true);
    expect(deps.updateTransaction).toHaveBeenCalledWith("tx1", { amount: 65 });

    const analysis = (await executeToolCall("get_spending_analysis", { month: 11, year: 2026 }, h)) as {
      ok: boolean;
      totals: { expense: number };
      previousTotals: { expense: number };
      expenseDeltaPct: number;
    };
    expect(analysis.ok).toBe(true);
    expect(analysis.totals.expense).toBe(50);
    expect(analysis.previousTotals.expense).toBe(100);
    expect(analysis.expenseDeltaPct).toBe(-50);

    const acc = (await executeToolCall("add_account", { name: "Inter", kind: "bank", balance: 500 }, h)) as { ok: boolean };
    expect(acc.ok).toBe(true);

    const corr = (await executeToolCall("correct_account_balance", { account: "Nubank", desiredBalance: 1234.5 }, h)) as { ok: boolean };
    expect(corr.ok).toBe(true);
    expect(deps.correctAccountBalance).toHaveBeenCalledWith("acc_nu", 1234.5);

    const cat = (await executeToolCall("add_category", { name: "Petshop", type: "expense" }, h)) as { ok: boolean };
    expect(cat.ok).toBe(true);
  });

  it("lista, aplica e gerencia recorrências e assinaturas", async () => {
    const recurring: Recurring[] = [
      { id: "r1", type: "expense", amount: 55, categoryId: "cat_food", description: "Netflix", dayOfMonth: 10, active: true, isSubscription: true, createdAt: "2026-01-01" },
    ];
    const deps = makeDeps({ recurring });
    const h = buildToolHandlers(deps);

    const list = (await executeToolCall("list_recurring", {}, h)) as { ok: boolean; summary: { subscriptionsTotal: number } };
    expect(list.ok).toBe(true);
    expect(list.summary.subscriptionsTotal).toBe(55);

    const app = (await executeToolCall("apply_recurring", { description: "Netflix" }, h)) as { ok: boolean };
    expect(app.ok).toBe(true);
    expect(deps.applyRecurring).toHaveBeenCalledWith("r1");

    const pause = (await executeToolCall("manage_recurring", { description: "Netflix", action: "pause" }, h)) as { ok: boolean };
    expect(pause.ok).toBe(true);
    expect(deps.updateRecurring).toHaveBeenCalledWith("r1", { active: false });
  });

  it("cria empréstimos, detecta atrasos via nextDue e gera cobrança WhatsApp com Pix", async () => {
    const contact: LoanContact = { id: "c1", name: "João Silva", phone: "11999998888", createdAt: "2026-01-01" };
    const loan: Loan = {
      id: "l1",
      contactId: "c1",
      direction: "lend",
      type: "monthly_interest",
      description: "Reforma",
      principalAmount: 1000,
      interestRate: 5,
      startDate: "2025-01-10T12:00:00.000Z",
      status: "active",
      createdAt: "2025-01-10",
    };
    const payments: LoanPayment[] = [];
    const deps = makeDeps({ loanContacts: [contact], loans: [loan], loanPayments: payments });
    const h = buildToolHandlers(deps);

    const created = (await executeToolCall(
      "add_loan",
      { contactName: "João", direction: "lend", type: "fixed_installments", amount: 600, interestRate: 0, installmentsCount: 3, description: "Celular" },
      h,
    )) as { ok: boolean };
    expect(created.ok).toBe(true);

    const overdue = (await executeToolCall("list_loans", { onlyOverdue: true }, h)) as {
      loans: { dueStatus: string; daysOverdue: number }[];
    };
    expect(overdue.loans).toHaveLength(1);
    expect(overdue.loans[0]!.dueStatus).toBe("overdue");
    expect(overdue.loans[0]!.daysOverdue).toBeGreaterThan(0);

    const msg = (await executeToolCall(
      "send_loan_message",
      { contactName: "João", mode: "charge", openWhatsApp: false },
      h,
    )) as { ok: boolean; includedPixKey: boolean; message: string };
    expect(msg.ok).toBe(true);
    expect(msg.includedPixKey).toBe(true);
    expect(msg.message).toContain("deywd@pix.com");
  });

  it("edita/exclui metas, gerencia escalas completas e cadastra/conclui lembretes de veículos", async () => {
    const goal: Goal = {
      id: "g1",
      name: "Viagem",
      type: "target_value",
      targetAmount: 5000,
      currentAmount: 1000,
      icon: "✈️",
      color: "#22C55E",
      isYielding: true,
      estimatedYield: 0.9,
      createdAt: "2026-01-01",
    };
    const shift: Shift = {
      id: "s1",
      name: "UTI Extra",
      type: "extra",
      value: 900,
      location: "Unimed",
      date: "2026-11-10",
      startTime: "07:00",
      endTime: "19:00",
      isPaid: false,
      createdAt: "2026-11-01",
    };
    const rule: ShiftRule = {
      id: "sr1",
      name: "Escala 12x36",
      type: "ordinary",
      recurrenceType: "rotative",
      startDate: "2026-01-01",
      workHours: 12,
      offHours: 36,
      startTime: "07:00",
      endTime: "19:00",
      createdAt: "2026-01-01",
    };
    const vehicle: Vehicle = { id: "v1", name: "Civic", fuelType: "flex", createdAt: "2026-01-01" };
    const reminder: VehicleReminder = {
      id: "vr1",
      vehicleId: "v1",
      title: "Revisão 60k",
      kind: "revisao",
      dueKm: 60000,
      repeatEveryKm: 10000,
      createdAt: "2026-01-01",
    };

    const deps = makeDeps({
      goals: [goal],
      shifts: [shift],
      shiftRules: [rule],
      vehicles: [vehicle],
      vehicleReminders: [reminder],
    });
    const h = buildToolHandlers(deps);

    expect(((await executeToolCall("update_goal", { goalTitle: "Viagem", targetAmount: 8000 }, h)) as { ok: boolean }).ok).toBe(true);
    expect(((await executeToolCall("delete_goal", { goalTitle: "Viagem" }, h)) as { ok: boolean }).ok).toBe(true);

    expect(((await executeToolCall("list_shift_rules", {}, h)) as { rules: unknown[] }).rules).toHaveLength(1);
    expect(((await executeToolCall("manage_shift_rule", { ruleName: "12x36", action: "extend", months: 6 }, h)) as { success: boolean }).success).toBe(true);
    expect(((await executeToolCall("update_shift", { shiftDate: "2026-11-10", shiftName: "UTI", value: 1000 }, h)) as { success: boolean }).success).toBe(true);
    expect(((await executeToolCall("receive_shifts_batch", { month: 11, year: 2026, locationOrName: "Unimed" }, h)) as { totalReceived: number }).totalReceived).toBe(900);
    expect(((await executeToolCall("remove_shift", { shiftDate: "2026-11-10", shiftName: "UTI" }, h)) as { success: boolean }).success).toBe(true);

    expect(((await executeToolCall("add_vehicle", { name: "HB20", fuelType: "flex" }, h)) as { ok: boolean }).ok).toBe(true);
    const fuel = (await executeToolCall("add_fueling", { vehicleName: "Civic", amount: 250, liters: 40, odometer: 60100 }, h)) as {
      ok: boolean;
      linkedToStatement: boolean;
    };
    expect(fuel.ok).toBe(true);
    expect(fuel.linkedToStatement).toBe(true);

    const done = (await executeToolCall("complete_vehicle_reminder", { title: "Revisão", odometer: 60100 }, h)) as {
      ok: boolean;
      nextScheduled: { dueKm: number } | null;
    };
    expect(done.ok).toBe(true);
    expect(done.nextScheduled?.dueKm).toBe(70100);
  });
});
