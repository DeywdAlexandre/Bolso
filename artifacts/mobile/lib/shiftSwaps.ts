import { localDayStart } from "./format";
import { roundMoney } from "./money";
import type { Shift, ShiftSwap } from "./types";

const DAY_MS = 86_400_000;

export type SwapSummary = {
  owedToMe: ShiftSwap[];
  iOwe: ShiftSwap[];
  settled: ShiftSwap[];
  owedToMeCount: number;
  iOweCount: number;
  owedToMeHours: number;
  iOweHours: number;
  /** Saldo líquido de horas: positivo = colegas te devem; negativo = você deve. */
  netHours: number;
};

/** Consolida permutas pendentes (a receber vs a pagar) e quitadas. */
export function summarizeShiftSwaps(swaps: ShiftSwap[]): SwapSummary {
  const owedToMe: ShiftSwap[] = [];
  const iOwe: ShiftSwap[] = [];
  const settled: ShiftSwap[] = [];

  for (const sw of swaps) {
    if (sw.status === "settled") {
      settled.push(sw);
    } else if (sw.direction === "owed_to_me") {
      owedToMe.push(sw);
    } else {
      iOwe.push(sw);
    }
  }

  owedToMe.sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  iOwe.sort((a, b) => a.originalDate.localeCompare(b.originalDate));
  settled.sort((a, b) => (b.settledDate ?? b.originalDate).localeCompare(a.settledDate ?? a.originalDate));

  const owedToMeHours = owedToMe.reduce((sum, s) => sum + (s.hours || 0), 0);
  const iOweHours = iOwe.reduce((sum, s) => sum + (s.hours || 0), 0);

  return {
    owedToMe,
    iOwe,
    settled,
    owedToMeCount: owedToMe.length,
    iOweCount: iOwe.length,
    owedToMeHours,
    iOweHours,
    netHours: owedToMeHours - iOweHours,
  };
}

export type UnpaidShiftItem = {
  shift: Shift;
  payer: string;
  amount: number;
  daysSince: number;
  isOverdue: boolean;
};

export type PayerReceivable = {
  payer: string;
  count: number;
  total: number;
  overdueCount: number;
  oldestDate: string;
  items: UnpaidShiftItem[];
};

export type UnpaidShiftsSummary = {
  items: UnpaidShiftItem[];
  byPayer: PayerReceivable[];
  totalPending: number;
  overdueCount: number;
  overdueTotal: number;
};

/**
 * Plantões extras já realizados (date <= todayStr) e ainda não pagos.
 * Considera em atraso quando `expectedPayDate < todayStr` ou quando já se passaram
 * `overdueDaysThreshold` dias desde a realização (padrão: 30 dias).
 */
export function summarizeUnpaidShifts(
  shifts: Shift[],
  todayStr: string,
  overdueDaysThreshold = 30,
): UnpaidShiftsSummary {
  const todayMs = localDayStart(todayStr).getTime();
  const items: UnpaidShiftItem[] = [];

  for (const shift of shifts) {
    if (shift.type !== "extra" || shift.isPaid) continue;
    const amount = shift.value ?? 0;
    if (amount <= 0) continue;
    if (shift.date > todayStr) continue;

    const shiftMs = localDayStart(shift.date).getTime();
    const daysSince = Math.max(0, Math.round((todayMs - shiftMs) / DAY_MS));
    const isOverdue = shift.expectedPayDate
      ? shift.expectedPayDate < todayStr
      : daysSince >= overdueDaysThreshold;
    const payer = shift.location?.trim() || shift.name.trim() || "Sem local";

    items.push({ shift, payer, amount: roundMoney(amount), daysSince, isOverdue });
  }

  items.sort((a, b) => a.shift.date.localeCompare(b.shift.date));

  const payerMap = new Map<string, PayerReceivable>();
  let totalPending = 0;
  let overdueCount = 0;
  let overdueTotal = 0;

  for (const item of items) {
    totalPending = roundMoney(totalPending + item.amount);
    if (item.isOverdue) {
      overdueCount++;
      overdueTotal = roundMoney(overdueTotal + item.amount);
    }
    const existing = payerMap.get(item.payer);
    if (existing) {
      existing.count++;
      existing.total = roundMoney(existing.total + item.amount);
      if (item.isOverdue) existing.overdueCount++;
      if (item.shift.date < existing.oldestDate) existing.oldestDate = item.shift.date;
      existing.items.push(item);
    } else {
      payerMap.set(item.payer, {
        payer: item.payer,
        count: 1,
        total: item.amount,
        overdueCount: item.isOverdue ? 1 : 0,
        oldestDate: item.shift.date,
        items: [item],
      });
    }
  }

  const byPayer = [...payerMap.values()].sort((a, b) => b.total - a.total);

  return { items, byPayer, totalPending, overdueCount, overdueTotal };
}
