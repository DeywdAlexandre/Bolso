import { describe, expect, it } from "vitest";

import { computeCashflowForecast } from "./cashflowForecast";
import type { Account, Loan, Recurring, Shift, Transaction } from "./types";

describe("computeCashflowForecast", () => {
  it("projeta saldo em 30, 60 e 90 dias cruzando cartão, fixos, plantões e empréstimos", () => {
    const card: Account = {
      id: "card_1",
      name: "Nubank Crédito",
      kind: "card",
      color: "#8B5CF6",
      initialBalance: 0,
      balanceDate: "2026-01-01",
      closingDay: 25,
      dueDay: 5,
      creditLimit: 5000,
      createdAt: "2026-01-01T12:00:00.000Z",
    };

    const transactions: Transaction[] = [
      {
        id: "tx_c1",
        type: "expense",
        amount: 500,
        categoryId: "cat_food",
        description: "Compra 1/2",
        date: "2026-11-10T12:00:00.000Z", // fecha 25/11, vence 05/12 (dentro de 30d)
        accountId: "card_1",
        createdAt: "2026-11-10T12:00:00.000Z",
      },
      {
        id: "tx_c2",
        type: "expense",
        amount: 500,
        categoryId: "cat_food",
        description: "Compra 2/2",
        date: "2026-12-10T12:00:00.000Z", // fecha 25/12, vence 05/01 (dentro de 60d)
        accountId: "card_1",
        createdAt: "2026-11-10T12:00:00.000Z",
      },
    ];

    const recurring: Recurring[] = [
      {
        id: "rec_1",
        type: "expense",
        amount: 1000,
        categoryId: "cat_home",
        description: "Aluguel",
        dayOfMonth: 10,
        active: true,
        lastApplied: "2026-11-10T12:00:00.000Z", // já pago em nov -> entra em dez, jan, fev
        createdAt: "2026-01-01T12:00:00.000Z",
      },
      {
        id: "rec_2",
        type: "income",
        amount: 4000,
        categoryId: "cat_salary",
        description: "Salário",
        dayOfMonth: 5,
        active: true,
        lastApplied: "2026-11-05T12:00:00.000Z", // entra em 05/12, 05/01, 05/02
        createdAt: "2026-01-01T12:00:00.000Z",
      },
    ];

    const shifts: Shift[] = [
      {
        id: "sh_1",
        name: "Extra UTI",
        type: "extra",
        value: 800,
        date: "2026-11-12",
        expectedPayDate: "2026-12-01",
        startTime: "07:00",
        endTime: "19:00",
        isPaid: false,
        createdAt: "2026-11-01T12:00:00.000Z",
      },
    ];

    const loans: Loan[] = [
      {
        id: "ln_1",
        contactId: "c1",
        type: "fixed_installments",
        direction: "lend",
        description: "Empréstimo João",
        principalAmount: 600,
        interestRate: 0,
        installmentsCount: 3,
        startDate: "2026-11-20", // parcelas em 20/12, 20/01, 20/02 (200 cada)
        status: "active",
        createdAt: "2026-11-20T12:00:00.000Z",
      },
    ];

    const forecast = computeCashflowForecast({
      currentBalance: 3000,
      accounts: [card],
      transactions,
      transfers: [],
      recurring,
      shifts,
      loans,
      loanPayments: [],
      todayStr: "2026-11-20",
    });

    const [h30, h60, h90] = forecast.horizons;
    // Em 30 dias (até 2026-12-20):
    // +800 (plantão 01/12) +4000 (salário 05/12) -500 (fatura 05/12) -1000 (aluguel 10/12) +200 (empréstimo 20/12) = +3500 -> 6500
    expect(h30!.projectedBalance).toBe(6500);
    expect(h30!.totalInflow).toBe(5000);
    expect(h30!.totalOutflow).toBe(1500);

    // Em 60 dias (até 2027-01-19):
    // +4000 (salário 05/01) -500 (fatura 05/01) -1000 (aluguel 10/01) = +2500 -> 9000
    expect(h60!.projectedBalance).toBe(9000);

    // Em 90 dias (até 2027-02-18):
    // +200 (empréstimo 20/01) +4000 (salário 05/02) -1000 (aluguel 10/02) = +3200 -> 12200
    expect(h90!.projectedBalance).toBe(12200);
  });

  it("identifica lowestPoint quando o saldo fica negativo no meio da janela", () => {
    const recurring: Recurring[] = [
      {
        id: "r1",
        type: "expense",
        amount: 2000,
        categoryId: "cat_home",
        description: "Aluguel",
        dayOfMonth: 25,
        active: true,
        createdAt: "2026-01-01T12:00:00.000Z",
      },
      {
        id: "r2",
        type: "income",
        amount: 3000,
        categoryId: "cat_salary",
        description: "Salário",
        dayOfMonth: 5,
        active: true,
        lastApplied: "2026-11-05T12:00:00.000Z",
        createdAt: "2026-01-01T12:00:00.000Z",
      },
    ];

    const forecast = computeCashflowForecast({
      currentBalance: 500,
      accounts: [],
      transactions: [],
      transfers: [],
      recurring,
      shifts: [],
      loans: [],
      loanPayments: [],
      todayStr: "2026-11-20",
    });

    expect(forecast.lowestPoint).toEqual({ date: "2026-11-25", balance: -1500 });
    expect(forecast.horizons[0]!.projectedBalance).toBe(1500);
  });
});
