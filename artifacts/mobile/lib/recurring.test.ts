import { describe, expect, it } from "vitest";

import { buildRecurringTransaction, findDueAutoRecurrings, isRecurringAppliedInMonth } from "./recurring";
import type { Recurring } from "./types";

const rec: Recurring = {
  id: "r1", type: "expense", amount: 50, categoryId: "cat_x", description: "Streaming",
  dayOfMonth: 31, active: true, createdAt: "2026-01-01T00:00:00.000Z",
} as unknown as Recurring;

describe("buildRecurringTransaction", () => {
  it("limita o dia ao último dia do mês (31 em fevereiro)", () => {
    const r = buildRecurringTransaction(rec, new Date(2026, 1, 10, 10));
    expect(new Date(r!.tx.date).getDate()).toBe(28);
    expect(r!.tx.recurringId).toBe("r1");
  });

  it("não aplica duas vezes no mesmo mês", () => {
    const first = buildRecurringTransaction(rec, new Date(2026, 2, 5, 10))!;
    const again = buildRecurringTransaction({ ...rec, lastApplied: first.appliedAt }, new Date(2026, 2, 20, 10));
    expect(again).toBeNull();
  });

  it("leva conta e forma de pagamento; sem conta usa a padrão", () => {
    const withAcc = buildRecurringTransaction({ ...rec, accountId: "nubank", paymentMethod: "pix" }, new Date(2026, 2, 5, 10))!;
    expect(withAcc.tx).toMatchObject({ accountId: "nubank", paymentMethod: "pix" });
    expect(buildRecurringTransaction(rec, new Date(2026, 2, 5, 10), "carteira")!.tx.accountId).toBe("carteira");
    expect(buildRecurringTransaction(rec, new Date(2026, 2, 5, 10))!.tx.accountId).toBeUndefined();
  });

  it("aplica novamente no mês seguinte", () => {
    const again = buildRecurringTransaction({ ...rec, lastApplied: new Date(2026, 2, 31, 12).toISOString() }, new Date(2026, 3, 2, 10));
    expect(again).not.toBeNull();
  });

  it("isRecurringAppliedInMonth é imune a deslocamento de fuso em datas ISO do dia 1", () => {
    expect(isRecurringAppliedInMonth({ lastApplied: "2026-05-01" }, 4, 2026)).toBe(true);
    expect(isRecurringAppliedInMonth({ lastApplied: "2026-05-01T00:00:00.000Z" }, 4, 2026)).toBe(true);
    expect(isRecurringAppliedInMonth({ lastApplied: "2026-05-01" }, 3, 2026)).toBe(false);
    expect(isRecurringAppliedInMonth({ lastApplied: undefined }, 4, 2026)).toBe(false);
  });

  it("findDueAutoRecurrings seleciona apenas ativas com autoApply cujo vencimento chegou e ainda não foi aplicado", () => {
    const list: Recurring[] = [
      { ...rec, id: "due_today", dayOfMonth: 10, autoApply: true },
      { ...rec, id: "due_past", dayOfMonth: 5, autoApply: true },
      { ...rec, id: "future", dayOfMonth: 20, autoApply: true },
      { ...rec, id: "manual", dayOfMonth: 5, autoApply: false },
      { ...rec, id: "inactive", dayOfMonth: 5, autoApply: true, active: false },
      { ...rec, id: "applied", dayOfMonth: 5, autoApply: true, lastApplied: "2026-05-05T12:00:00.000Z" },
    ];
    const due = findDueAutoRecurrings(list, new Date(2026, 4, 10, 9)); // 10/05/2026
    expect(due.map((r) => r.id)).toEqual(["due_today", "due_past"]);

    // Dia 31 em fevereiro (dia 28) deve disparar
    const feb = findDueAutoRecurrings([{ ...rec, id: "d31", dayOfMonth: 31, autoApply: true }], new Date(2026, 1, 28, 9));
    expect(feb.map((r) => r.id)).toEqual(["d31"]);
  });
});
