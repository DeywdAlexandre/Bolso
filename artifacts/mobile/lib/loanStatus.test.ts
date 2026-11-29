import { describe, expect, it } from "vitest";

import { isLoanPaidOff, reconcileLoanStatuses } from "./loanStatus";
import type { Loan, LoanPayment } from "./types";

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: "l1", contactId: "c", direction: "lend", type: "monthly_interest", description: "x",
  principalAmount: 1000, interestRate: 10, startDate: "2026-08-10", status: "active", createdAt: "2026-08-10", ...over,
});
const pay = (over: Partial<LoanPayment>): LoanPayment => ({
  id: "p", loanId: "l1", amount: 0, interestPaid: 0, principalPaid: 0, date: "2026-09-10", isMainExtratEntry: false, createdAt: "x", ...over,
});

describe("isLoanPaidOff", () => {
  it("juros mensais: só quitado quando todo o principal volta", () => {
    expect(isLoanPaidOff(loan(), [pay({ amount: 100, interestPaid: 100 })])).toBe(false);
    expect(isLoanPaidOff(loan(), [pay({ amount: 600, principalPaid: 600 }), pay({ id: "p2", amount: 400, principalPaid: 400 })])).toBe(true);
  });

  it("parcelas fixas: quitado ao pagar principal + juros contratados", () => {
    const l = loan({ type: "fixed_installments", installmentsCount: 2 });
    expect(isLoanPaidOff(l, [pay({ amount: 550 })])).toBe(false);
    expect(isLoanPaidOff(l, [pay({ amount: 550 }), pay({ id: "p2", amount: 550 })])).toBe(true);
  });

  it("ignora pagamentos de outros empréstimos", () => {
    expect(isLoanPaidOff(loan(), [pay({ loanId: "outro", principalPaid: 1000, amount: 1000 })])).toBe(false);
  });
});

describe("reconcileLoanStatuses", () => {
  it("marca como concluído quando quitado e retorna null se nada mudou", () => {
    const payments = [pay({ amount: 1000, principalPaid: 1000 })];
    const next = reconcileLoanStatuses([loan()], payments, "now")!;
    expect(next[0].status).toBe("completed");
    expect(next[0].updatedAt).toBe("now");
    expect(reconcileLoanStatuses(next, payments)).toBeNull();
  });

  it("reabre o empréstimo quando um pagamento é excluído", () => {
    const next = reconcileLoanStatuses([loan({ status: "completed" })], [])!;
    expect(next[0].status).toBe("active");
  });
});
