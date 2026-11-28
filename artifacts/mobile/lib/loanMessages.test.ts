import { describe, expect, it } from "vitest";
import { buildLoanChargeMessage, buildLoanReceiptMessage, formatWhatsappPhone } from "./loanMessages";

describe("loanMessages", () => {
  it("normalizes Brazilian phone numbers for wa.me", () => {
    expect(formatWhatsappPhone("(11) 98765-4321")).toBe("5511987654321");
    expect(formatWhatsappPhone("+55 21 99999-0000")).toBe("5521999990000");
    expect(formatWhatsappPhone("123")).toBeNull();
  });

  it("builds polite charge message including Pix key for lent loans", () => {
    const msg = buildLoanChargeMessage({
      contact: { name: "Carlos Silva" },
      loan: { description: "Reforma", direction: "lend", principalAmount: 1000, interestRate: 10, type: "fixed_installments", installmentsCount: 2 },
      totalPaid: 550,
      totalRemaining: 550,
      nextDueDate: "2026-07-10",
      pixKey: "carlos@pix.com",
    });
    expect(msg).toContain("Olá Carlos");
    expect(msg).toContain("Reforma");
    expect(msg).toContain("carlos@pix.com");
  });

  it("builds receipt message showing paid off state", () => {
    const msg = buildLoanReceiptMessage({
      contact: { name: "Ana" },
      loan: { description: "Celular" },
      payment: { amount: 500, date: "2026-06-15T12:00:00.000Z" },
      remainingAfter: 0,
    });
    expect(msg).toContain("Quitada");
  });
});
