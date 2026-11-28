import { describe, expect, it } from "vitest";

import { summarizeShiftSwaps, summarizeUnpaidShifts } from "./shiftSwaps";
import type { Shift, ShiftSwap } from "./types";

const baseSwap: ShiftSwap = {
  id: "sw_1",
  colleagueName: "Dr. Carlos",
  direction: "owed_to_me",
  shiftName: "Plantão UTI",
  originalDate: "2026-11-10",
  hours: 12,
  status: "pending",
  createdAt: "2026-11-10T12:00:00.000Z",
};

describe("summarizeShiftSwaps", () => {
  it("separa permutas a receber, a pagar e quitadas com saldo líquido de horas", () => {
    const swaps: ShiftSwap[] = [
      baseSwap,
      { ...baseSwap, id: "sw_2", colleagueName: "Dra. Ana", direction: "owed_to_me", hours: 24, originalDate: "2026-11-05" },
      { ...baseSwap, id: "sw_3", colleagueName: "Dr. João", direction: "i_owe", hours: 12, originalDate: "2026-11-12" },
      { ...baseSwap, id: "sw_4", colleagueName: "Dra. Bia", status: "settled", settledDate: "2026-11-20", hours: 12 },
    ];

    const summary = summarizeShiftSwaps(swaps);
    expect(summary.owedToMeCount).toBe(2);
    expect(summary.iOweCount).toBe(1);
    expect(summary.settled).toHaveLength(1);
    expect(summary.owedToMeHours).toBe(36);
    expect(summary.iOweHours).toBe(12);
    expect(summary.netHours).toBe(24);
    expect(summary.owedToMe[0]?.id).toBe("sw_2"); // mais antigo primeiro
  });
});

describe("summarizeUnpaidShifts", () => {
  const mkShift = (overrides: Partial<Shift>): Shift => ({
    id: "sh_1",
    name: "Extra PS",
    type: "extra",
    value: 1200,
    date: "2026-10-10",
    startTime: "07:00",
    endTime: "19:00",
    isPaid: false,
    createdAt: "2026-10-01T12:00:00.000Z",
    ...overrides,
  });

  it("agrupa plantões extras já realizados e não pagos por pagador e detecta atrasos", () => {
    const shifts: Shift[] = [
      mkShift({ id: "s1", location: "Santa Casa", date: "2026-10-01", value: 1200 }), // 50 dias -> atrasado
      mkShift({ id: "s2", location: "Santa Casa", date: "2026-11-10", value: 1000 }), // 10 dias -> no prazo
      mkShift({ id: "s3", location: "Cooperativa", date: "2026-11-05", value: 900, expectedPayDate: "2026-11-15" }), // prazo estourado
      mkShift({ id: "s4", location: "Cooperativa", date: "2026-12-05", value: 1500 }), // futuro -> fora de realizados
      mkShift({ id: "s5", location: "Santa Casa", date: "2026-10-15", value: 1200, isPaid: true }), // já pago -> fora
      mkShift({ id: "s6", type: "ordinary", date: "2026-10-15", value: undefined }), // ordinário -> fora
    ];

    const summary = summarizeUnpaidShifts(shifts, "2026-11-20", 30);
    expect(summary.items).toHaveLength(3);
    expect(summary.totalPending).toBe(3100);
    expect(summary.overdueCount).toBe(2);
    expect(summary.overdueTotal).toBe(2100);
    expect(summary.byPayer).toHaveLength(2);
    expect(summary.byPayer[0]).toMatchObject({
      payer: "Santa Casa",
      count: 2,
      total: 2200,
      overdueCount: 1,
      oldestDate: "2026-10-01",
    });
    expect(summary.byPayer[1]).toMatchObject({
      payer: "Cooperativa",
      count: 1,
      total: 900,
      overdueCount: 1,
    });
  });
});
