import { describe, expect, it } from "vitest";

import { computeMaintenance } from "./maintenance";
import type { Goal, Recurring, Transaction } from "./types";

const rec: Recurring = {
  id: "r1", type: "expense", amount: 50, categoryId: "cat_x", description: "Streaming",
  dayOfMonth: 31, active: true, autoApply: true, createdAt: "2026-01-01T00:00:00.000Z",
} as unknown as Recurring;

const goal: Goal = {
  id: "g1", name: "Reserva", type: "target", currentAmount: 1000, isYielding: true,
  estimatedYield: 1, icon: "star", color: "#10b981", createdAt: "2026-01-01T00:00:00.000Z",
} as unknown as Goal;

const tx = { id: "t0", type: "expense", amount: 10, categoryId: "c", description: "x", date: "2026-02-01", createdAt: "x" } as Transaction;

describe("computeMaintenance", () => {
  it("aplica fixo automático vencido (dia 31 em fevereiro vence no dia 28) com vínculo ao fixo", () => {
    const m = computeMaintenance({ transactions: [tx], recurring: [rec], goals: [], goalDeposits: [], defaultAccountId: "acc" }, new Date(2026, 1, 28, 10));
    expect(m.changed).toBe(true);
    expect(m.transactions).toHaveLength(2);
    expect(m.transactions![0].recurringId).toBe("r1");
    expect(m.transactions![0].accountId).toBe("acc");
    expect(m.recurring![0].lastApplied).toBeTruthy();
  });

  it("não lança em dobro quando rodar de novo no mesmo mês", () => {
    const first = computeMaintenance({ transactions: [], recurring: [rec], goals: [], goalDeposits: [] }, new Date(2026, 1, 28, 10));
    const again = computeMaintenance({ transactions: first.transactions!, recurring: first.recurring!, goals: [], goalDeposits: [] }, new Date(2026, 1, 28, 18));
    expect(again.changed).toBe(false);
    expect(again.transactions).toBeUndefined();
  });

  it("ignora fixos sem autoApply ou ainda não vencidos", () => {
    const manual = { ...rec, autoApply: false } as Recurring;
    const later = { ...rec, id: "r2", dayOfMonth: 20 } as Recurring;
    const m = computeMaintenance({ transactions: [], recurring: [manual, later], goals: [], goalDeposits: [] }, new Date(2026, 2, 10, 10));
    expect(m.changed).toBe(false);
  });

  it("credita rendimento pendente das metas", () => {
    const m = computeMaintenance({ transactions: [], recurring: [], goals: [goal], goalDeposits: [] }, new Date("2026-02-01T00:00:00.000Z"));
    expect(m.changed).toBe(true);
    expect(m.goalDeposits).toHaveLength(1);
    expect(m.goals![0].currentAmount).toBe(1010);
  });
});
