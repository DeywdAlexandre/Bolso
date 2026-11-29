import { computeGoalYields } from "./goalYield";
import { buildRecurringTransaction, findDueAutoRecurrings } from "./recurring";
import type { Goal, GoalDeposit, Recurring, Transaction } from "./types";

export type MaintenanceInput = {
  transactions: Transaction[];
  recurring: Recurring[];
  goals: Goal[];
  goalDeposits: GoalDeposit[];
  defaultAccountId?: string;
};

export type MaintenanceResult = {
  /** Listas novas (só presentes quando mudaram). */
  transactions?: Transaction[];
  recurring?: Recurring[];
  goals?: Goal[];
  goalDeposits?: GoalDeposit[];
  changed: boolean;
};

/**
 * Manutenção diária pura (sem I/O), usada pela tarefa em segundo plano.
 * Usa as mesmas regras do app em primeiro plano (`findDueAutoRecurrings` / `buildRecurringTransaction`
 * / `computeGoalYields`), garantindo que nada seja lançado em dobro.
 */
export function computeMaintenance(input: MaintenanceInput, now: Date): MaintenanceResult {
  const result: MaintenanceResult = { changed: false };

  // 1) Fixos automáticos vencidos no mês
  const due = findDueAutoRecurrings(input.recurring, now);
  const newTxs: Transaction[] = [];
  const applied = new Map<string, { appliedAt: string; updatedAt: string }>();
  for (const r of due) {
    const built = buildRecurringTransaction(r, now, input.defaultAccountId);
    if (!built) continue;
    newTxs.push(built.tx);
    applied.set(r.id, { appliedAt: built.appliedAt, updatedAt: built.tx.createdAt });
  }
  if (newTxs.length > 0) {
    result.transactions = [...newTxs, ...input.transactions];
    result.recurring = input.recurring.map((r) => {
      const info = applied.get(r.id);
      return info ? { ...r, lastApplied: info.appliedAt, updatedAt: info.updatedAt } : r;
    });
    result.changed = true;
  }

  // 2) Rendimentos mensais pendentes das metas
  const { goals, deposits } = computeGoalYields(input.goals, now);
  if (deposits.length > 0) {
    result.goals = goals;
    result.goalDeposits = [...deposits, ...input.goalDeposits];
    result.changed = true;
  }

  return result;
}
