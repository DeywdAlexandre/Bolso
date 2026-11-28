import { describe, expect, it } from "vitest";

import { computeBudgetProgress } from "./budgets";
import type { Category, CategoryBudget, Transaction } from "./types";

const categories: Category[] = [
  { id: "cat_food", name: "Alimentação", icon: "coffee", color: "#F59E0B", type: "expense" },
  { id: "cat_fun", name: "Lazer", icon: "film", color: "#8B5CF6", type: "expense" },
  { id: "cat_home", name: "Moradia", icon: "home", color: "#3B82F6", type: "expense" },
];

const budgets: CategoryBudget[] = [
  { id: "b1", categoryId: "cat_food", monthlyLimit: 1000, createdAt: "2026-01-01T12:00:00.000Z" },
  { id: "b2", categoryId: "cat_fun", monthlyLimit: 400, createdAt: "2026-01-01T12:00:00.000Z" },
  { id: "b3", categoryId: "cat_home", monthlyLimit: 2000, createdAt: "2026-01-01T12:00:00.000Z" },
];

const transactions: Transaction[] = [
  // Alimentação: 850 em maio/2026 (85% -> warning), incluindo dia 1 em UTC (testa timezone)
  { id: "t1", type: "expense", amount: 500, categoryId: "cat_food", description: "Mercado", date: "2026-05-01T00:00:00.000Z", createdAt: "2026-05-01T12:00:00.000Z" },
  { id: "t2", type: "expense", amount: 350, categoryId: "cat_food", description: "Restaurante", date: "2026-05-15", createdAt: "2026-05-15T12:00:00.000Z" },
  // Outro mês (abril) -> ignorado
  { id: "t3", type: "expense", amount: 900, categoryId: "cat_food", description: "Mercado Abril", date: "2026-04-30", createdAt: "2026-04-30T12:00:00.000Z" },
  // Lazer: 460 -> 115% (exceeded)
  { id: "t4", type: "expense", amount: 460, categoryId: "cat_fun", description: "Show", date: "2026-05-10", createdAt: "2026-05-10T12:00:00.000Z" },
  // Moradia: 1000 -> 50% (ok)
  { id: "t5", type: "expense", amount: 1000, categoryId: "cat_home", description: "Aluguel", date: "2026-05-05", createdAt: "2026-05-05T12:00:00.000Z" },
  // Receita na mesma categoria -> ignorada
  { id: "t6", type: "income", amount: 500, categoryId: "cat_food", description: "Reembolso", date: "2026-05-08", createdAt: "2026-05-08T12:00:00.000Z" },
];

describe("computeBudgetProgress", () => {
  it("classifica ok (<80%), warning (>=80%) e exceeded (>=100%) e ordena por maior consumo", () => {
    const res = computeBudgetProgress(budgets, transactions, categories, 4, 2026); // mês 4 = maio
    expect(res.items.map((i) => i.categoryName)).toEqual(["Lazer", "Alimentação", "Moradia"]);
    expect(res.items[0]).toMatchObject({ spent: 460, limit: 400, remaining: -60, percent: 115, status: "exceeded" });
    expect(res.items[1]).toMatchObject({ spent: 850, limit: 1000, remaining: 150, percent: 85, status: "warning" });
    expect(res.items[2]).toMatchObject({ spent: 1000, limit: 2000, remaining: 1000, percent: 50, status: "ok" });
    expect(res.exceededItems).toHaveLength(1);
    expect(res.warningItems).toHaveLength(1);
    expect(res.totalLimit).toBe(3400);
    expect(res.totalSpent).toBe(2310);
  });
});
