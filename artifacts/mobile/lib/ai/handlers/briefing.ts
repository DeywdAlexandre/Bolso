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
  Recurring,
  Shift,
  ShiftSwap,
  Transaction,
  Transfer,
  Vehicle,
  VehicleExpense,
  VehicleReminder,
} from "../../types";
import { computeBudgetProgress } from "../../budgets";
import { computeCashflowForecast } from "../../cashflowForecast";
import { toIsoDay } from "../../format";
import { computeGoalSummary } from "../../goals";
import { nextDue } from "../../loanDue";
import { isRecurringAppliedInMonth } from "../../recurring";
import { monthInsights } from "../../shifts";
import { summarizeShiftSwaps, summarizeUnpaidShifts } from "../../shiftSwaps";
import { reminderLabel, reminderStatus } from "../../vehicleReminders";
import { computeVehicleStats } from "../../vehicleStats";

export function buildBriefingHandlers(deps: {
  shifts: Shift[];
  shiftSwaps?: ShiftSwap[];
  recurring: Recurring[];
  loans: Loan[];
  loanPayments?: LoanPayment[];
  loanContacts?: LoanContact[];
  goals: Goal[];
  goalDeposits?: GoalDeposit[];
  budgets?: CategoryBudget[];
  transactions?: Transaction[];
  categories?: Category[];
  accounts?: Account[];
  transfers?: Transfer[];
  cardImports?: CardImport[];
  currentBalance?: number;
  vehicles?: Vehicle[];
  fuelings?: Fueling[];
  oilChanges?: OilChange[];
  vehicleExpenses?: VehicleExpense[];
  vehicleReminders?: VehicleReminder[];
}) {
  return {
    get_morning_briefing: async () => {
      const now = new Date();
      const todayStr = toIsoDay(now); // YYYY-MM-DD
      const currentDay = now.getDate();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();

      // 1. Escalas do dia de hoje + conflitos do mês
      const todayShifts = deps.shifts.filter((s) => s.date === todayStr);
      const shiftInsights = monthInsights(deps.shifts, currentYear, currentMonth);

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

      // 3. Empréstimos ativos com vencimento e atrasos reais
      const activeLoans = deps.loans
        .filter((l) => l.status === "active" || l.status === undefined)
        .map((l) => {
          const contact = (deps.loanContacts ?? []).find((c) => c.id === l.contactId);
          const due = nextDue(l, deps.loanPayments ?? [], now);
          return {
            contactName: contact?.name ?? null,
            description: l.description,
            amount: l.principalAmount,
            type: l.direction === "lend" ? "Emprestado para alguém" : "Devendo para alguém",
            nextDueDate: due?.dueDate ?? null,
            dueStatus: due?.status ?? null,
            daysOverdue: due?.daysOverdue ?? 0,
            dueAmount: due?.amount ?? null,
          };
        });

      // 4. Metas de economia com sugestão mensal e progresso
      const goalsSummary = deps.goals.map((g) => {
        const s = computeGoalSummary(g, deps.goalDeposits ?? [], now);
        return {
          name: g.name,
          target: g.targetAmount,
          current: s.currentAmount,
          percent: g.targetAmount ? s.progressPct : null,
          isCompleted: s.isCompleted,
          suggestedMonthlyDeposit: s.suggestedMonthlyDeposit,
        };
      });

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

      // 7. Alertas de veículos (óleo + lembretes vencidos ou próximos por data/km)
      const vehicleAlerts: { vehicle: string; item: string; state: "overdue" | "soon"; detail: string }[] = [];
      for (const v of deps.vehicles ?? []) {
        const stats = computeVehicleStats(
          v,
          deps.fuelings ?? [],
          deps.oilChanges ?? [],
          deps.vehicleExpenses ?? [],
        );
        if (stats.oilStatus === "overdue" || stats.oilStatus === "soon") {
          vehicleAlerts.push({
            vehicle: v.name,
            item: "Troca de óleo",
            state: stats.oilStatus,
            detail:
              stats.kmRemainingOil != null
                ? stats.kmRemainingOil <= 0
                  ? `passou ${Math.abs(Math.round(stats.kmRemainingOil))} km`
                  : `faltam ${Math.round(stats.kmRemainingOil)} km`
                : "atenção",
          });
        }
        for (const r of (deps.vehicleReminders ?? []).filter((rem) => rem.vehicleId === v.id && !rem.doneAt)) {
          const st = reminderStatus(r, todayStr, stats.lastOdometer);
          if (st.state === "overdue" || st.state === "soon") {
            vehicleAlerts.push({
              vehicle: v.name,
              item: r.title,
              state: st.state,
              detail: reminderLabel(st, r),
            });
          }
        }
      }

      // 8. Alerta de fluxo de caixa nos próximos 30 dias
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
            location: s.location,
            type: s.type === "ordinary" ? "Ordinário" : "Extra",
            time: `${s.startTime} - ${s.endTime}`,
            value: s.value,
          })),
          shiftConflictDays: shiftInsights.conflictDays,
          unpaidShifts: {
            totalPending: unpaidShifts.totalPending,
            overdueCount: unpaidShifts.overdueCount,
            overdueTotal: unpaidShifts.overdueTotal,
          },
          pendingSwaps: {
            owedToMeCount: swapsSummary.owedToMeCount,
            iOweCount: swapsSummary.iOweCount,
          },
          vehicleAlerts,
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
          loans: activeLoans,
          overdueLoansCount: activeLoans.filter((l) => l.dueStatus === "overdue").length,
          goals: goalsSummary,
        },
      };
    },
  };
}
