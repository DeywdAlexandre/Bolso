import { findAccount, parsePaymentMethod } from "../../accounts";
import {
  computeGoalSummary,
  estimateEmergencyFundTarget,
  futureValue,
  monthsToReachTarget,
  requiredMonthlyDeposit,
  simulateExtraContribution,
} from "../../goals";
import type { Account, Goal, GoalDeposit, PaymentMethod, Transaction } from "../../types";

export function buildGoalHandlers(deps: {
  goals: Goal[];
  goalDeposits: GoalDeposit[];
  transactions?: Transaction[];
  accounts?: Account[];
  defaultAccountId?: string;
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
}) {
  return {
    async listGoals() {
      const list = deps.goals.map((g) => {
        const s = computeGoalSummary(g, deps.goalDeposits);
        return {
          id: g.id,
          name: g.name,
          type: g.type,
          currentAmount: s.currentAmount,
          targetAmount: g.targetAmount ?? null,
          monthlyAmount: g.monthlyAmount ?? null,
          progressPct: g.targetAmount ? s.progressPct : null,
          isCompleted: s.isCompleted,
          remainingAmount: s.remainingAmount,
          remainingMonths: s.remainingMonths,
          suggestedMonthlyDeposit: s.suggestedMonthlyDeposit,
          totalYieldEarned: s.totalYieldEarned,
          estimatedYieldPct: g.isYielding ? g.estimatedYield : 0,
          notes: g.notes,
        };
      });

      const emergency = deps.transactions
        ? estimateEmergencyFundTarget(deps.transactions, 6)
        : null;

      return {
        goals: list,
        totalSaved: list.reduce((sum, g) => sum + g.currentAmount, 0),
        emergencyFundReference6m: emergency && emergency.monthsSampled > 0 ? emergency : undefined,
      };
    },

    async addGoalDeposit(args: {
      goalTitle: string;
      amount: number;
      type?: "deposit" | "withdraw";
      account?: string;
      paymentMethod?: string;
      createTransaction?: boolean;
      notes?: string;
    }) {
      const goal = deps.goals.find((g) =>
        g.name.toLowerCase().includes(args.goalTitle.toLowerCase()),
      );
      if (!goal) {
        return {
          ok: false,
          error: "Meta não encontrada.",
          availableGoals: deps.goals.map((g) => g.name),
        };
      }
      if (!(args.amount > 0)) {
        return { ok: false, error: "Informe um valor maior que zero." };
      }

      const mode = args.type === "withdraw" ? "withdraw" : "deposit";
      if (mode === "withdraw" && args.amount > goal.currentAmount + 0.005) {
        return {
          ok: false,
          error: `Saldo insuficiente na meta "${goal.name}". Disponível: R$ ${goal.currentAmount.toFixed(2)}.`,
        };
      }

      let accountId: string | undefined = deps.defaultAccountId;
      let accountName: string | undefined;
      if (args.account && deps.accounts) {
        const found = findAccount(deps.accounts, args.account);
        if (!found) {
          return {
            ok: false,
            error: `Conta "${args.account}" não encontrada.`,
            availableAccounts: deps.accounts.map((a) => a.name),
          };
        }
        accountId = found.id;
        accountName = found.name;
      } else if (accountId && deps.accounts) {
        accountName = deps.accounts.find((a) => a.id === accountId)?.name;
      }

      const createTransaction = args.createTransaction ?? true;
      const deposit = await deps.addGoalDeposit({
        goalId: goal.id,
        amount: args.amount,
        type: mode,
        date: new Date().toISOString(),
        notes: args.notes?.trim() || undefined,
        createTransaction,
        accountId: createTransaction ? accountId : undefined,
        paymentMethod: createTransaction ? parsePaymentMethod(args.paymentMethod) : undefined,
      });

      const newBalance = Math.max(0, goal.currentAmount + (mode === "withdraw" ? -args.amount : args.amount));
      return {
        ok: true,
        mode,
        goal: {
          name: goal.name,
          newBalance,
          targetAmount: goal.targetAmount ?? null,
          progressPct: goal.targetAmount ? Math.min(100, Math.round((newBalance / goal.targetAmount) * 100)) : null,
        },
        accountName: createTransaction ? accountName : undefined,
        deposit,
      };
    },

    async createGoal(args: {
      name: string;
      type?: "target_value" | "monthly_habit";
      targetAmount?: number;
      monthlyAmount?: number;
      months?: number;
      yieldPctMonthly?: number;
      useEmergencyFundEstimate?: boolean;
      emergencyMonths?: number;
      notes?: string;
    }) {
      if (!deps.addGoal) {
        return { ok: false, error: "Criação de metas não disponível." };
      }
      const name = args.name?.trim();
      if (!name) return { ok: false, error: "Informe o nome da meta." };

      const type = args.type ?? (args.monthlyAmount && !args.targetAmount ? "monthly_habit" : "target_value");
      const months = Math.max(1, Math.round(args.months ?? 12));
      const yieldPct = args.yieldPctMonthly ?? 0.9;

      let targetAmount = args.targetAmount;
      let emergencyRef: { monthlyAverage: number; targetAmount: number; monthsSampled: number } | undefined;
      if (
        type === "target_value" &&
        (args.useEmergencyFundEstimate || (!targetAmount && /emerg[êe]ncia|reserva/i.test(name))) &&
        deps.transactions
      ) {
        const est = estimateEmergencyFundTarget(deps.transactions, args.emergencyMonths ?? 6);
        if (est.targetAmount > 0) {
          targetAmount = est.targetAmount;
          emergencyRef = est;
        }
      }

      if (type === "target_value" && !(targetAmount && targetAmount > 0)) {
        return { ok: false, error: "Informe o valor alvo (targetAmount) da meta." };
      }
      if (type === "monthly_habit" && !(args.monthlyAmount && args.monthlyAmount > 0)) {
        return { ok: false, error: "Informe o valor mensal (monthlyAmount) do hábito." };
      }

      const targetDate = new Date();
      targetDate.setMonth(targetDate.getMonth() + months);

      const icon = /emerg|reserva/i.test(name)
        ? "🛡️"
        : /viag|férias/i.test(name)
          ? "✈️"
          : /carro|moto|veíc/i.test(name)
            ? "🚗"
            : /casa|im[óo]vel|ap/i.test(name)
              ? "🏠"
              : "💰";

      const created = await deps.addGoal({
        name,
        type,
        targetAmount: type === "target_value" ? targetAmount : undefined,
        monthlyAmount: type === "monthly_habit" ? args.monthlyAmount : undefined,
        targetDate: targetDate.toISOString(),
        icon,
        color: type === "monthly_habit" ? "#06B6D4" : "#22C55E",
        notes: args.notes?.trim() || undefined,
        isYielding: yieldPct > 0,
        estimatedYield: Math.max(0, yieldPct),
      });

      const suggestedMonthly =
        type === "target_value" && targetAmount
          ? requiredMonthlyDeposit(0, targetAmount, yieldPct, months)
          : args.monthlyAmount ?? 0;

      return {
        ok: true,
        goal: created,
        suggestedMonthlyDeposit: suggestedMonthly,
        emergencyEstimateUsed: emergencyRef,
      };
    },

    async simulateGoal(args: {
      goalTitle?: string;
      targetAmount?: number;
      currentAmount?: number;
      monthlyAmount?: number;
      extraMonthly?: number;
      months?: number;
      yieldPctMonthly?: number;
    }) {
      if (args.goalTitle) {
        const goal = deps.goals.find((g) =>
          g.name.toLowerCase().includes(args.goalTitle!.toLowerCase()),
        );
        if (!goal) {
          return { ok: false, error: "Meta não encontrada.", availableGoals: deps.goals.map((g) => g.name) };
        }
        const summary = computeGoalSummary(goal, deps.goalDeposits);
        const rate = args.yieldPctMonthly ?? (goal.isYielding ? goal.estimatedYield : 0);

        if (args.extraMonthly && args.extraMonthly > 0) {
          const base = args.monthlyAmount ?? (summary.suggestedMonthlyDeposit || goal.monthlyAmount || 300);
          const sim = simulateExtraContribution(goal, base, args.extraMonthly);
          return { ok: true, goal: goal.name, summary, simulation: sim };
        }

        if (args.monthlyAmount && args.monthlyAmount > 0 && goal.targetAmount) {
          const monthsNeeded = monthsToReachTarget(goal.currentAmount, goal.targetAmount, args.monthlyAmount, rate);
          return {
            ok: true,
            goal: goal.name,
            currentAmount: goal.currentAmount,
            targetAmount: goal.targetAmount,
            monthlyAmount: args.monthlyAmount,
            yieldPctMonthly: rate,
            monthsToReach: monthsNeeded,
          };
        }

        return { ok: true, goal: goal.name, summary };
      }

      const pv = Math.max(0, args.currentAmount ?? 0);
      const rate = Math.max(0, args.yieldPctMonthly ?? 0.9);
      const months = Math.max(1, Math.round(args.months ?? 12));

      if (args.targetAmount && args.targetAmount > 0) {
        if (args.monthlyAmount && args.monthlyAmount > 0) {
          const needed = monthsToReachTarget(pv, args.targetAmount, args.monthlyAmount, rate);
          return {
            ok: true,
            targetAmount: args.targetAmount,
            monthlyAmount: args.monthlyAmount,
            yieldPctMonthly: rate,
            monthsToReach: needed,
          };
        }
        const required = requiredMonthlyDeposit(pv, args.targetAmount, rate, months);
        return {
          ok: true,
          targetAmount: args.targetAmount,
          months,
          yieldPctMonthly: rate,
          requiredMonthlyDeposit: required,
        };
      }

      if (args.monthlyAmount && args.monthlyAmount > 0) {
        return {
          ok: true,
          monthlyAmount: args.monthlyAmount,
          months,
          yieldPctMonthly: rate,
          projectedBalance: futureValue(pv, args.monthlyAmount, rate, months),
          totalContributed: pv + args.monthlyAmount * months,
        };
      }

      return { ok: false, error: "Informe goalTitle, targetAmount ou monthlyAmount para simular." };
    },

    async updateGoal(args: {
      goalTitle: string;
      newName?: string;
      targetAmount?: number;
      monthlyAmount?: number;
      months?: number;
      yieldPctMonthly?: number;
      notes?: string;
    }) {
      if (!deps.updateGoal) return { ok: false, error: "Edição de metas não configurada." };
      const goal = deps.goals.find((g) =>
        g.name.toLowerCase().includes((args.goalTitle ?? "").toLowerCase()),
      );
      if (!goal) {
        return {
          ok: false,
          error: "Meta não encontrada.",
          availableGoals: deps.goals.map((g) => g.name),
        };
      }
      const patch: Partial<Goal> = {};
      if (args.newName?.trim()) patch.name = args.newName.trim();
      if (args.targetAmount !== undefined && args.targetAmount > 0) patch.targetAmount = args.targetAmount;
      if (args.monthlyAmount !== undefined && args.monthlyAmount > 0) patch.monthlyAmount = args.monthlyAmount;
      if (args.months !== undefined && args.months > 0) {
        const d = new Date();
        d.setMonth(d.getMonth() + Math.round(args.months));
        patch.targetDate = d.toISOString();
      }
      if (args.yieldPctMonthly !== undefined && args.yieldPctMonthly >= 0) {
        patch.isYielding = args.yieldPctMonthly > 0;
        patch.estimatedYield = args.yieldPctMonthly;
      }
      if (args.notes !== undefined) patch.notes = args.notes.trim() || undefined;
      await deps.updateGoal(goal.id, patch);
      return { ok: true, goal: { ...goal, ...patch } };
    },

    async deleteGoal(args: { goalTitle: string }) {
      if (!deps.removeGoal) return { ok: false, error: "Exclusão de metas não configurada." };
      const goal = deps.goals.find((g) =>
        g.name.toLowerCase().includes((args.goalTitle ?? "").toLowerCase()),
      );
      if (!goal) {
        return {
          ok: false,
          error: "Meta não encontrada.",
          availableGoals: deps.goals.map((g) => g.name),
        };
      }
      await deps.removeGoal(goal.id);
      return { ok: true, deleted: goal.name };
    },
  };
}
