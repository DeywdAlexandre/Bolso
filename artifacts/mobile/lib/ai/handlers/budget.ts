import { computeBudgetProgress } from "../../budgets";
import { computeCashflowForecast } from "../../cashflowForecast";
import { toIsoDay } from "../../format";
import { findCategory } from "./transaction";
import type {
  Account,
  CardImport,
  Category,
  CategoryBudget,
  Loan,
  LoanPayment,
  Recurring,
  Shift,
  Transaction,
  Transfer,
} from "../../types";

export function buildBudgetAndForecastHandlers(deps: {
  budgets: CategoryBudget[];
  upsertBudget: (categoryId: string, monthlyLimit: number) => Promise<CategoryBudget>;
  removeBudget: (categoryIdOrId: string) => Promise<void>;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  transfers: Transfer[];
  cardImports?: CardImport[];
  currentBalance: number;
  recurring: Recurring[];
  shifts: Shift[];
  loans: Loan[];
  loanPayments: LoanPayment[];
}) {
  return {
    async listBudgets(args?: { month?: number; year?: number }) {
      const now = new Date();
      const month = args?.month ? args.month - 1 : now.getMonth();
      const year = args?.year ?? now.getFullYear();
      const summary = computeBudgetProgress(deps.budgets, deps.transactions, deps.categories, month, year);
      return {
        ok: true,
        period: `${String(month + 1).padStart(2, "0")}/${year}`,
        totalLimit: summary.totalLimit,
        totalSpent: summary.totalSpent,
        items: summary.items.map((i) => ({
          category: i.categoryName,
          spent: i.spent,
          limit: i.limit,
          remaining: i.remaining,
          percent: i.percent,
          status: i.status,
        })),
      };
    },

    async setBudget(args: { category: string; monthlyLimit: number }) {
      if (!args || typeof args.monthlyLimit !== "number" || args.monthlyLimit <= 0) {
        return { ok: false, error: "monthlyLimit deve ser maior que zero." };
      }
      const cat = findCategory(deps.categories, args.category || "", "expense");
      if (!cat) {
        const list = deps.categories
          .filter((c) => c.type === "expense")
          .map((c) => c.name)
          .join(", ");
        return { ok: false, error: `Categoria de despesa não encontrada. Disponíveis: ${list}` };
      }
      const saved = await deps.upsertBudget(cat.id, args.monthlyLimit);
      return { ok: true, category: cat.name, monthlyLimit: saved.monthlyLimit };
    },

    async removeBudget(args: { category: string }) {
      const cat = findCategory(deps.categories, args.category || "", "expense");
      if (!cat) return { ok: false, error: `Categoria "${args.category}" não encontrada.` };
      const existing = deps.budgets.find((b) => b.categoryId === cat.id);
      if (!existing) return { ok: false, error: `Não existe orçamento configurado para "${cat.name}".` };
      await deps.removeBudget(existing.id);
      return { ok: true, removedCategory: cat.name };
    },

    async getCashflowForecast(args?: { days?: number }) {
      const todayStr = toIsoDay(new Date());
      const forecast = computeCashflowForecast({
        currentBalance: deps.currentBalance,
        accounts: deps.accounts,
        transactions: deps.transactions,
        transfers: deps.transfers,
        cardImports: deps.cardImports,
        recurring: deps.recurring,
        shifts: deps.shifts,
        loans: deps.loans,
        loanPayments: deps.loanPayments,
        todayStr,
      });
      const limitDays = args?.days === 60 ? 60 : args?.days === 90 ? 90 : 30;
      const horizon = forecast.horizons.find((h) => h.days === limitDays) ?? forecast.horizons[0]!;
      return {
        ok: true,
        today: forecast.today,
        currentBalance: forecast.currentBalance,
        horizons: forecast.horizons,
        lowestPoint: forecast.lowestPoint,
        upcomingEvents: forecast.events.filter((e) => e.date <= horizon.endDate).slice(0, 15),
      };
    },
  };
}
