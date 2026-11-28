import { toIsoDay } from "../../format";
import { summarizeShiftSwaps, summarizeUnpaidShifts } from "../../shiftSwaps";
import type { Shift, ShiftSwap, ShiftSwapDirection } from "../../types";

export function buildShiftSwapHandlers(deps: {
  shifts: Shift[];
  shiftSwaps: ShiftSwap[];
  addShiftSwap: (input: Omit<ShiftSwap, "id" | "status" | "createdAt" | "updatedAt">) => Promise<ShiftSwap>;
  settleShiftSwap: (id: string, settledDate?: string) => Promise<void>;
}) {
  return {
    async listShiftSwaps() {
      const todayStr = toIsoDay(new Date());
      const swaps = summarizeShiftSwaps(deps.shiftSwaps);
      const unpaid = summarizeUnpaidShifts(deps.shifts, todayStr, 30);
      return {
        ok: true,
        swaps: {
          owedToMeCount: swaps.owedToMeCount,
          owedToMeHours: swaps.owedToMeHours,
          iOweCount: swaps.iOweCount,
          iOweHours: swaps.iOweHours,
          netHours: swaps.netHours,
          owedToMe: swaps.owedToMe.map((s) => ({
            id: s.id,
            colleagueName: s.colleagueName,
            shiftName: s.shiftName,
            date: s.originalDate,
            hours: s.hours,
          })),
          iOwe: swaps.iOwe.map((s) => ({
            id: s.id,
            colleagueName: s.colleagueName,
            shiftName: s.shiftName,
            date: s.originalDate,
            hours: s.hours,
          })),
        },
        unpaidCompletedShifts: {
          totalPending: unpaid.totalPending,
          count: unpaid.items.length,
          overdueCount: unpaid.overdueCount,
          overdueTotal: unpaid.overdueTotal,
          byPayer: unpaid.byPayer.map((p) => ({
            payer: p.payer,
            count: p.count,
            total: p.total,
            overdueCount: p.overdueCount,
          })),
        },
      };
    },

    async addShiftSwap(args: {
      colleagueName: string;
      direction: ShiftSwapDirection;
      shiftName?: string;
      originalDate?: string;
      hours?: number;
      notes?: string;
    }) {
      const colleagueName = args?.colleagueName?.trim();
      if (!colleagueName) return { ok: false, error: "Informe o nome do colega." };
      const direction: ShiftSwapDirection = args.direction === "i_owe" ? "i_owe" : "owed_to_me";
      const created = await deps.addShiftSwap({
        colleagueName,
        direction,
        shiftName: args.shiftName?.trim() || "Plantão",
        originalDate:
          args.originalDate && /^\d{4}-\d{2}-\d{2}$/.test(args.originalDate)
            ? args.originalDate
            : toIsoDay(new Date()),
        hours: args.hours && args.hours > 0 ? args.hours : 12,
        notes: args.notes?.trim() || undefined,
      });
      return { ok: true, swap: created };
    },

    async settleShiftSwap(args: { colleagueName: string; originalDate?: string }) {
      const norm = (args?.colleagueName ?? "").trim().toLowerCase();
      if (!norm) return { ok: false, error: "Informe o nome do colega." };
      const pending = deps.shiftSwaps.filter(
        (s) =>
          s.status === "pending" &&
          s.colleagueName.toLowerCase().includes(norm) &&
          (!args.originalDate || s.originalDate === args.originalDate),
      );
      if (pending.length === 0) {
        return { ok: false, error: `Nenhuma permuta pendente encontrada com "${args.colleagueName}".` };
      }
      const target = pending[0]!;
      await deps.settleShiftSwap(target.id);
      return {
        ok: true,
        settled: {
          colleagueName: target.colleagueName,
          shiftName: target.shiftName,
          originalDate: target.originalDate,
          hours: target.hours,
        },
      };
    },
  };
}
