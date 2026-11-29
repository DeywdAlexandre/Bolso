import type { Loan, LoanPayment } from "./types";

const EPS = 0.01;

/** Valor de um pagamento (usa `amount`; se ausente, soma principal + juros). */
function paymentValue(p: LoanPayment): number {
  if (typeof p.amount === "number" && Number.isFinite(p.amount)) return p.amount;
  return (p.principalPaid || 0) + (p.interestPaid || 0);
}

/**
 * Empréstimo totalmente quitado?
 * - Juros mensais: quitado quando todo o principal foi devolvido.
 * - Parcelas fixas: quitado quando o total contratado (principal + juros) foi pago.
 */
export function isLoanPaidOff(loan: Loan, payments: LoanPayment[]): boolean {
  const mine = payments.filter((p) => p.loanId === loan.id);
  if (loan.type === "fixed_installments") {
    const total = loan.principalAmount * (1 + (loan.interestRate || 0) / 100);
    const paid = mine.reduce((s, p) => s + paymentValue(p), 0);
    return total - paid <= EPS;
  }
  const paidPrincipal = mine.reduce((s, p) => s + (p.principalPaid || 0), 0);
  return loan.principalAmount - paidPrincipal <= EPS;
}

/**
 * Ajusta `status` de cada empréstimo conforme os pagamentos:
 * quitado → "completed"; com saldo (ex.: pagamento excluído) → volta a "active".
 * Retorna `null` quando nada mudou (evita gravações desnecessárias).
 */
export function reconcileLoanStatuses(loans: Loan[], payments: LoanPayment[], nowIso: string = new Date().toISOString()): Loan[] | null {
  let changed = false;
  const next = loans.map((l) => {
    const status: Loan["status"] = isLoanPaidOff(l, payments) ? "completed" : "active";
    if (status === l.status) return l;
    changed = true;
    return { ...l, status, updatedAt: nowIso };
  });
  return changed ? next : null;
}
