import { describe, expect, it } from "vitest";
import {
  computeGoalSummary,
  estimateEmergencyFundTarget,
  futureValue,
  monthsToReachTarget,
  requiredMonthlyDeposit,
  simulateExtraContribution,
} from "./goals";
import type { Goal, GoalDeposit, Transaction } from "./types";

const baseGoal = (over: Partial<Goal> = {}): Goal => ({
  id: "g1",
  name: "Viagem",
  type: "target_value",
  targetAmount: 12000,
  targetDate: "2027-06-01T12:00:00.000Z",
  currentAmount: 3000,
  isYielding: true,
  estimatedYield: 0.9,
  icon: "✈️",
  color: "#3B82F6",
  createdAt: "2026-01-01T12:00:00.000Z",
  ...over,
});

describe("goals math & analytics", () => {
  it("computes future value with and without yield", () => {
    expect(futureValue(1000, 500, 0, 12)).toBe(7000);
    const withYield = futureValue(1000, 500, 1, 12);
    expect(withYield).toBeGreaterThan(7000);
  });

  it("computes required monthly deposit and months to reach target", () => {
    expect(requiredMonthlyDeposit(2000, 14000, 0, 12)).toBe(1000);
    expect(requiredMonthlyDeposit(15000, 12000, 0.9, 12)).toBe(0);
    expect(monthsToReachTarget(0, 6000, 1000, 0)).toBe(6);
    expect(monthsToReachTarget(0, 6000, 1000, 1)).toBe(6);
    expect(monthsToReachTarget(0, 6000, 0, 0)).toBeNull();
  });

  it("computes summary with deposits, withdrawals, yield and milestones", () => {
    const goal = baseGoal({ currentAmount: 6000, targetAmount: 12000 });
    const deposits: GoalDeposit[] = [
      { id: "d1", goalId: "g1", amount: 7000, type: "deposit", date: "2026-01-10T12:00:00.000Z", createdAt: "2026-01-10T12:00:00.000Z" },
      { id: "d2", goalId: "g1", amount: 1500, type: "withdraw", date: "2026-02-10T12:00:00.000Z", createdAt: "2026-02-10T12:00:00.000Z" },
      { id: "d3", goalId: "g1", amount: 500, type: "yield", date: "2026-03-10T12:00:00.000Z", createdAt: "2026-03-10T12:00:00.000Z" },
    ];
    const summary = computeGoalSummary(goal, deposits, new Date("2026-06-01T12:00:00.000Z"));
    expect(summary.totalDeposited).toBe(7000);
    expect(summary.totalWithdrawn).toBe(1500);
    expect(summary.netContributed).toBe(5500);
    expect(summary.totalYieldEarned).toBe(500);
    expect(summary.progressPct).toBe(50);
    expect(summary.isCompleted).toBe(false);
    expect(summary.milestones.filter((m) => m.reached).map((m) => m.percent)).toEqual([25, 50]);
    expect(summary.suggestedMonthlyDeposit).toBeGreaterThan(0);
  });

  it("simulates extra monthly contribution savings in months", () => {
    const goal = baseGoal({ currentAmount: 2000, targetAmount: 14000, isYielding: false, estimatedYield: 0 });
    const sim = simulateExtraContribution(goal, 1000, 500);
    expect(sim.baseMonths).toBe(12);
    expect(sim.boostedMonths).toBe(8);
    expect(sim.monthsSaved).toBe(4);
  });

  it("estimates emergency fund from real monthly expenses excluding savings", () => {
    const txs: Transaction[] = [
      { id: "1", type: "expense", amount: 3000, categoryId: "food", description: "Mercado", date: "2026-05-10T12:00:00.000Z", createdAt: "2026-05-10T12:00:00.000Z" },
      { id: "2", type: "expense", amount: 1000, categoryId: "savings", description: "Depósito Meta", date: "2026-05-12T12:00:00.000Z", createdAt: "2026-05-12T12:00:00.000Z" },
      { id: "3", type: "expense", amount: 5000, categoryId: "housing", description: "Aluguel", date: "2026-04-05T12:00:00.000Z", createdAt: "2026-04-05T12:00:00.000Z" },
      { id: "4", type: "income", amount: 9000, categoryId: "salary", description: "Salário", date: "2026-05-01T12:00:00.000Z", createdAt: "2026-05-01T12:00:00.000Z" },
    ];
    const res = estimateEmergencyFundTarget(txs, 6, new Date("2026-05-20T12:00:00.000Z"));
    expect(res.monthsSampled).toBe(2);
    expect(res.monthlyAverage).toBe(4000);
    expect(res.targetAmount).toBe(24000);
  });
});
