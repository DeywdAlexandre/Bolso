import { isSameMonth } from "./format";
import { roundMoney } from "./money";
import type { Category, CategoryBudget, Transaction } from "./types";

export type BudgetStatus = "ok" | "warning" | "exceeded";

export type BudgetProgressItem = {
  budget: CategoryBudget;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  spent: number;
  limit: number;
  remaining: number;
  /** Razão gasto / limite (ex.: 0.85 = 85%). */
  ratio: number;
  percent: number;
  status: BudgetStatus;
};

export type BudgetSummary = {
  items: BudgetProgressItem[];
  totalLimit: number;
  totalSpent: number;
  overallRatio: number;
  warningItems: BudgetProgressItem[];
  exceededItems: BudgetProgressItem[];
};

export const BUDGET_WARNING_RATIO = 0.8;

/**
 * Calcula o consumo de cada teto mensal no mês/ano informado (mês 0-indexed).
 * Status: ok (< 80%), warning (>= 80% e < 100%), exceeded (>= 100%).
 */
export function computeBudgetProgress(
  budgets: CategoryBudget[],
  transactions: Transaction[],
  categories: Category[],
  month: number,
  year: number,
): BudgetSummary {
  const spentByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    if (!isSameMonth(tx.date, month, year)) continue;
    spentByCategory.set(tx.categoryId, roundMoney((spentByCategory.get(tx.categoryId) ?? 0) + tx.amount));
  }

  const catById = new Map<string, Category>();
  for (const c of categories) catById.set(c.id, c);

  const items: BudgetProgressItem[] = budgets
    .filter((b) => b.monthlyLimit > 0)
    .map((budget) => {
      const cat = catById.get(budget.categoryId);
      const spent = spentByCategory.get(budget.categoryId) ?? 0;
      const limit = roundMoney(budget.monthlyLimit);
      const remaining = roundMoney(limit - spent);
      const ratio = limit > 0 ? spent / limit : 0;
      const percent = Math.round(ratio * 100);
      const status: BudgetStatus =
        ratio >= 1 ? "exceeded" : ratio >= BUDGET_WARNING_RATIO ? "warning" : "ok";

      return {
        budget,
        categoryName: cat?.name ?? "Categoria",
        categoryIcon: cat?.icon ?? "tag",
        categoryColor: cat?.color ?? "#10B981",
        spent,
        limit,
        remaining,
        ratio,
        percent,
        status,
      };
    })
    .sort((a, b) => b.ratio - a.ratio);

  const totalLimit = roundMoney(items.reduce((s, i) => s + i.limit, 0));
  const totalSpent = roundMoney(items.reduce((s, i) => s + i.spent, 0));
  const overallRatio = totalLimit > 0 ? totalSpent / totalLimit : 0;

  return {
    items,
    totalLimit,
    totalSpent,
    overallRatio,
    warningItems: items.filter((i) => i.status === "warning"),
    exceededItems: items.filter((i) => i.status === "exceeded"),
  };
}
