import type {
  Account,
  CardImport,
  Category,
  CategoryBudget,
  Goal,
  Loan,
  LoanPayment,
  Recurring,
  Shift,
  ShiftSwap,
  Transaction,
  Transfer,
} from "../../types";
import { computeBudgetProgress } from "../../budgets";
import { computeCashflowForecast } from "../../cashflowForecast";
import { toIsoDay } from "../../format";
import { isRecurringAppliedInMonth } from "../../recurring";
import { summarizeShiftSwaps, summarizeUnpaidShifts } from "../../shiftSwaps";

export function buildBriefingHandlers(deps: {
  shifts: Shift[];
  shiftSwaps?: ShiftSwap[];
  recurring: Recurring[];
  loans: Loan[];
  loanPayments?: LoanPayment[];
  goals: Goal[];
  budgets?: CategoryBudget[];
  transactions?: Transaction[];
  categories?: Category[];
  accounts?: Account[];
  transfers?: Transfer[];
  cardImports?: CardImport[];
  currentBalance?: number;
}) {
  return {
    get_morning_briefing: async () => {
      const now = new Date();
      const todayStr = toIsoDay(now); // YYYY-MM-DD
      const currentDay = now.getDate();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      // 1. Escalas do dia de hoje
      const todayShifts = deps.shifts.filter((s) => s.date === todayStr);

      // 2. Contas recorrentes vencendo hoje ou atrasadas
      const accountsVencendoHoje: Recurring[] = [];
      const accountsAtrasadas: Recurring[] = [];

      deps.recurring.forEach((rec) => {
        if (!rec.active) return;

        const isAppliedThisMonth = isRecurringAppliedInMonth(rec, currentMonth, currentYear);

        if (!isAppliedThisMonth) {
          if (rec.dayOfMonth === currentDay) {
            accountsVencendoHoje.push(rec);
          } else if (rec.dayOfMonth < currentDay) {
            accountsAtrasadas.push(rec);
          }
        }
      });

      // 3. Empréstimos ativos e com saldo pendente
      const activeLoans = deps.loans.filter((l) => l.status === "active" || l.status === undefined);

      // 4. Metas de economia
      const goalsSummary = deps.goals.map((g) => ({
        name: g.name,
        target: g.targetAmount,
        current: g.currentAmount,
        percent: g.targetAmount ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0,
      }));

      // 5. Alertas de orçamento (>= 80% do teto mensal)
      const budgetProgress =
        deps.budgets && deps.transactions && deps.categories
          ? computeBudgetProgress(deps.budgets, deps.transactions, deps.categories, currentMonth, currentYear)
          : null;
      const budgetAlerts = budgetProgress
        ? [...budgetProgress.exceededItems, ...budgetProgress.warningItems].map((b) => ({
            category: b.categoryName,
            spent: b.spent,
            limit: b.limit,
            percent: b.percent,
            status: b.status,
          }))
        : [];

      // 6. Plantões realizados e não pagos (atrasados +30d) e permutas pendentes
      const unpaidShifts = summarizeUnpaidShifts(deps.shifts, todayStr, 30);
      const swapsSummary = summarizeShiftSwaps(deps.shiftSwaps ?? []);

      // 7. Alerta de fluxo de caixa nos próximos 30 dias
      const forecast30 =
        deps.currentBalance !== undefined
          ? computeCashflowForecast({
              currentBalance: deps.currentBalance,
              accounts: deps.accounts ?? [],
              transactions: deps.transactions ?? [],
              transfers: deps.transfers ?? [],
              cardImports: deps.cardImports ?? [],
              recurring: deps.recurring,
              shifts: deps.shifts,
              loans: deps.loans,
              loanPayments: deps.loanPayments ?? [],
              todayStr,
            })
          : null;

      return {
        success: true,
        date: todayStr,
        briefing: {
          shiftsToday: todayShifts.map((s) => ({
            name: s.name,
            type: s.type === "ordinary" ? "Ordinário" : "Extra",
            time: `${s.startTime} - ${s.endTime}`,
            value: s.value,
          })),
          unpaidShifts: {
            totalPending: unpaidShifts.totalPending,
            overdueCount: unpaidShifts.overdueCount,
            overdueTotal: unpaidShifts.overdueTotal,
          },
          pendingSwaps: {
            owedToMeCount: swapsSummary.owedToMeCount,
            iOweCount: swapsSummary.iOweCount,
          },
          budgetAlerts,
          cashflow30d: forecast30
            ? {
                currentBalance: forecast30.currentBalance,
                projected30d: forecast30.horizons[0]!.projectedBalance,
                negativeRisk: forecast30.lowestPoint.balance < 0,
                lowestPoint: forecast30.lowestPoint,
              }
            : undefined,
          bills: {
            vencendoHoje: accountsVencendoHoje.map((b) => ({
              description: b.description,
              amount: b.amount,
              type: b.type === "income" ? "Recebimento" : "Pagamento",
            })),
            atrasadas: accountsAtrasadas.map((b) => ({
              description: b.description,
              amount: b.amount,
              dayOfMonth: b.dayOfMonth,
              type: b.type === "income" ? "Recebimento" : "Pagamento",
            })),
          },
          loans: activeLoans.map((l) => ({
            description: l.description,
            amount: l.principalAmount,
            type: l.direction === "lend" ? "Emprestado para alguém" : "Devendo para alguém",
          })),
          goals: goalsSummary,
        },
      };
    },
  };
}
