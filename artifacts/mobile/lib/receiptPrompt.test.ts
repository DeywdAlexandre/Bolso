import { describe, expect, it } from "vitest";

import { buildReceiptPrompt, parseReceiptResponse, ReceiptParseError } from "./receiptPrompt";
import type { Account, Category } from "./types";

const categories: Category[] = [
  { id: "cat_food", name: "Alimentação", icon: "coffee", color: "#F59E0B", type: "expense" },
  { id: "cat_health", name: "Saúde", icon: "heart", color: "#EF4444", type: "expense" },
  { id: "cat_salary", name: "Salário", icon: "briefcase", color: "#10B981", type: "income" },
];

const accounts: Account[] = [
  { id: "acc_nu", name: "Nubank", kind: "bank", color: "#8B5CF6", initialBalance: 0, balanceDate: "2026-01-01", createdAt: "x" },
  { id: "card_xp", name: "XP Visa", kind: "card", color: "#111", initialBalance: 0, balanceDate: "2026-01-01", createdAt: "x" },
];

describe("receiptPrompt", () => {
  it("monta prompt incluindo categorias, contas e observação do usuário", () => {
    const prompt = buildReceiptPrompt({
      categories,
      accounts,
      todayStr: "2026-11-28",
      hint: "paguei no Nubank",
    });
    expect(prompt).toContain("Alimentação, Saúde");
    expect(prompt).toContain("Nubank (bank)");
    expect(prompt).toContain("XP Visa (cartão de crédito)");
    expect(prompt).toContain("paguei no Nubank");
  });

  it("interpreta JSON envolto em markdown e resolve categoria, conta e forma de pagamento", () => {
    const raw = "```json\n" + JSON.stringify({
      type: "expense",
      amount: "84,90",
      date: "28/11/2026",
      description: "Supermercado Extra",
      category: "Alimentação",
      account: "Nubank",
      paymentMethod: "pix",
      installments: 1,
    }) + "\n```";

    const parsed = parseReceiptResponse(raw, { categories, accounts, fallbackDate: "2026-11-28" });
    expect(parsed).toEqual({
      type: "expense",
      amount: 84.9,
      date: "2026-11-28",
      description: "Supermercado Extra",
      categoryId: "cat_food",
      categoryName: "Alimentação",
      accountId: "acc_nu",
      accountName: "Nubank",
      paymentMethod: "pix",
      installments: 1,
    });
  });

  it("força paymentMethod credit quando a conta identificada é cartão e mantém parcelas", () => {
    const raw = JSON.stringify({
      type: "expense",
      amount: 600,
      date: "2026-11-25",
      description: "Farmácia São Paulo",
      category: "Saúde",
      account: "XP Visa",
      paymentMethod: "debit",
      installments: 3,
    });
    const parsed = parseReceiptResponse(raw, { categories, accounts, fallbackDate: "2026-11-28" });
    expect(parsed.accountId).toBe("card_xp");
    expect(parsed.paymentMethod).toBe("credit");
    expect(parsed.installments).toBe(3);
  });

  it("lança ReceiptParseError quando não encontra valor válido", () => {
    expect(() =>
      parseReceiptResponse(JSON.stringify({ type: "expense", amount: 0 }), {
        categories,
        accounts,
        fallbackDate: "2026-11-28",
      }),
    ).toThrow(ReceiptParseError);
  });
});
