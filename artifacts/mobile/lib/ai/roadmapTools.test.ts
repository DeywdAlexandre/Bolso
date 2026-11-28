import { describe, expect, it } from "vitest";

import { buildBriefingHandlers } from "./handlers/briefing";
import { buildBudgetAndForecastHandlers } from "./handlers/budget";
import { buildShiftSwapHandlers } from "./handlers/shiftSwap";
import { buildTransactionHandlers } from "./handlers/transaction";
import type { Category, CategoryBudget, Shift, ShiftSwap, Transaction } from "../types";

const categories: Category[] = [
  { id: "cat_food", name: "Alimentação", icon: "coffee", color: "#F59E0B", type: "expense" },
  { id: "cat_fun", name: "Lazer", icon: "film", color: "#8B5CF6", type: "expense" },
];

describe("AI Roadmap tools (budgets, forecast, swaps, briefing)", () => {
  it("setBudget / listBudgets / removeBudget gerenciam tetos por categoria", async () => {
    const budgets: CategoryBudget[] = [];
    const handlers = buildBudgetAndForecastHandlers({
      budgets,
      upsertBudget: async (categoryId, monthlyLimit) => {
        const b: CategoryBudget = {
          id: "bdg_1",
          categoryId,
          monthlyLimit,
          createdAt: "2026-05-01T12:00:00.000Z",
        };
        budgets.push(b);
        return b;
      },
      removeBudget: async (id) => {
        const idx = budgets.findIndex((b) => b.id === id);
        if (idx >= 0) budgets.splice(idx, 1);
      },
      transactions: [
        {
          id: "t1",
          type: "expense",
          amount: 850,
          categoryId: "cat_food",
          description: "Supermercado",
          date: "2026-05-10",
          createdAt: "2026-05-10T12:00:00.000Z",
        },
      ],
      categories,
      accounts: [],
      transfers: [],
      currentBalance: 2000,
      recurring: [],
      shifts: [],
      loans: [],
      loanPayments: [],
    });

    const created = await handlers.setBudget({ category: "Alimentação", monthlyLimit: 1000 });
    expect(created).toMatchObject({ ok: true, category: "Alimentação", monthlyLimit: 1000 });

    const listed = await handlers.listBudgets({ month: 5, year: 2026 });
    expect(listed.items[0]).toMatchObject({ category: "Alimentação", spent: 850, percent: 85, status: "warning" });

    const removed = await handlers.removeBudget({ category: "Alimentação" });
    expect(removed).toMatchObject({ ok: true, removedCategory: "Alimentação" });
    expect(budgets).toHaveLength(0);
  });

  it("addShiftSwap / listShiftSwaps / settleShiftSwap gerenciam permutas", async () => {
    const swaps: ShiftSwap[] = [];
    const handlers = buildShiftSwapHandlers({
      shifts: [],
      shiftSwaps: swaps,
      addShiftSwap: async (input) => {
        const sw: ShiftSwap = { ...input, id: "sw_1", status: "pending", createdAt: "2026-11-01T12:00:00.000Z" };
        swaps.push(sw);
        return sw;
      },
      settleShiftSwap: async (id) => {
        const item = swaps.find((s) => s.id === id);
        if (item) item.status = "settled";
      },
    });

    const added = await handlers.addShiftSwap({
      colleagueName: "Dr. Carlos",
      direction: "owed_to_me",
      shiftName: "UTI",
      originalDate: "2026-11-10",
      hours: 12,
    });
    expect(added.ok).toBe(true);

    const listed = await handlers.listShiftSwaps();
    expect(listed.swaps.owedToMeCount).toBe(1);
    expect(listed.swaps.owedToMeHours).toBe(12);

    const settled = await handlers.settleShiftSwap({ colleagueName: "carlos" });
    expect(settled.ok).toBe(true);
    expect(swaps[0]?.status).toBe("settled");
  });

  it("addTransaction via IA com data YYYY-MM-DD não desloca dia/mês", async () => {
    const saved: Transaction[] = [];
    const handlers = buildTransactionHandlers({
      transactions: saved,
      categories,
      addTransaction: async (t) => {
        saved.push(t);
      },
      removeTransaction: async () => {},
      addRecurring: async () => {},
      accounts: [
        {
          id: "card_1",
          name: "Nubank",
          kind: "card",
          color: "#8B5CF6",
          initialBalance: 0,
          balanceDate: "2026-01-01",
          closingDay: 25,
          dueDay: 5,
          createdAt: "2026-01-01T12:00:00.000Z",
        },
      ],
      balances: { accounts: [], cards: [], unassigned: 0, total: 0, hasAccounts: true },
      addTransfer: async () => {
        throw new Error("unused");
      },
    });

    const res = await handlers.addTransaction({
      type: "expense",
      amount: 300,
      category: "Alimentação",
      description: "Mercado",
      date: "2026-05-01",
      account: "Nubank",
      installments: 3,
    });

    expect(res.ok).toBe(true);
    expect(saved.map((t) => t.date.slice(0, 10))).toEqual(["2026-05-01", "2026-06-01", "2026-07-01"]);
  });

  it("get_morning_briefing inclui alertas de orçamento (>=80%) e plantões não pagos", async () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const unpaidShift: Shift = {
      id: "sh_old",
      name: "Extra PS",
      location: "Santa Casa",
      type: "extra",
      value: 1100,
      date: "2025-01-10",
      startTime: "07:00",
      endTime: "19:00",
      isPaid: false,
      createdAt: "2025-01-10T12:00:00.000Z",
    };

    const { get_morning_briefing } = buildBriefingHandlers({
      shifts: [unpaidShift],
      shiftSwaps: [],
      recurring: [],
      loans: [],
      goals: [],
      budgets: [{ id: "b1", categoryId: "cat_food", monthlyLimit: 500, createdAt: "2026-01-01T12:00:00.000Z" }],
      transactions: [
        {
          id: "tx1",
          type: "expense",
          amount: 450,
          categoryId: "cat_food",
          description: "Mercado",
          date: `${y}-${m}-05`,
          createdAt: `${y}-${m}-05T12:00:00.000Z`,
        },
      ],
      categories,
      currentBalance: 1000,
    });

    const res = await get_morning_briefing();
    expect(res.briefing.budgetAlerts).toHaveLength(1);
    expect(res.briefing.budgetAlerts[0]).toMatchObject({ category: "Alimentação", percent: 90, status: "warning" });
    expect(res.briefing.unpaidShifts).toMatchObject({ totalPending: 1100, overdueCount: 1, overdueTotal: 1100 });
  });
});
