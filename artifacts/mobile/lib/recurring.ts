import { genId, isSameMonth } from "./format";
import type { Recurring, Transaction } from "./types";

/** Verifica se a recorrência já foi aplicada no mês/ano informado (mês 0-indexed), sem risco de deslocamento de fuso. */
export function isRecurringAppliedInMonth(
  r: Pick<Recurring, "lastApplied">,
  month: number,
  year: number,
): boolean {
  if (!r.lastApplied) return false;
  return isSameMonth(r.lastApplied, month, year);
}

/**
 * Monta a transação do mês corrente para uma recorrência, ou null se ela já foi
 * aplicada neste mês. Dias maiores que o mês (ex.: 31 em fevereiro) caem no último dia.
 */
export function buildRecurringTransaction(
  r: Recurring,
  now: Date,
  fallbackAccountId?: string,
): { tx: Transaction; appliedAt: string } | null {
  const month = now.getMonth();
  const year = now.getFullYear();

  if (isRecurringAppliedInMonth(r, month, year)) return null;

  const targetDay = Math.min(r.dayOfMonth, new Date(year, month + 1, 0).getDate());
  const targetDate = new Date(year, month, targetDay, 12, 0, 0);
  const nowIso = now.toISOString();

  return {
    appliedAt: targetDate.toISOString(),
    tx: {
      id: genId(),
      type: r.type,
      amount: r.amount,
      categoryId: r.categoryId,
      description: r.description,
      date: targetDate.toISOString(),
      accountId: r.accountId ?? fallbackAccountId,
      paymentMethod: r.paymentMethod,
      recurringId: r.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

/**
 * Retorna as recorrências ativas com `autoApply: true` cujo dia de vencimento no mês atual
 * já chegou (ou passou) e que ainda não foram aplicadas neste mês.
 */
export function findDueAutoRecurrings(recurring: Recurring[], now: Date): Recurring[] {
  const month = now.getMonth();
  const year = now.getFullYear();
  const todayDay = now.getDate();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

  return recurring.filter((r) => {
    if (!r.active || !r.autoApply) return false;
    if (isRecurringAppliedInMonth(r, month, year)) return false;
    const dueDay = Math.min(r.dayOfMonth, lastDayOfMonth);
    return todayDay >= dueDay;
  });
}
