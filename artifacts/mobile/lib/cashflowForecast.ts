import { computeCardSummary } from "./cards";
import { addDaysIso, localDayStart, toIsoDay } from "./format";
import { addMonthsClamped, nextDue } from "./loanDue";
import { roundMoney } from "./money";
import { isRecurringAppliedInMonth } from "./recurring";
import type { Account, CardImport, Loan, LoanPayment, Recurring, Shift, Transaction, Transfer } from "./types";

export type ForecastEventKind = "card" | "recurring" | "shift" | "loan";

export type ForecastEvent = {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  subtitle?: string;
  /** Positivo = entrada, negativo = saída. */
  amount: number;
  kind: ForecastEventKind;
  runningBalance: number;
};

export type ForecastHorizon = {
  days: 30 | 60 | 90;
  endDate: string;
  projectedBalance: number;
  totalInflow: number;
  totalOutflow: number;
  netChange: number;
  eventsCount: number;
};

export type CashflowForecast = {
  today: string;
  currentBalance: number;
  horizons: ForecastHorizon[];
  events: ForecastEvent[];
  lowestPoint: { date: string; balance: number };
};

export type CashflowForecastInput = {
  currentBalance: number;
  accounts: Account[];
  transactions: Transaction[];
  transfers: Transfer[];
  cardImports?: CardImport[];
  recurring: Recurring[];
  shifts: Shift[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  todayStr: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

function clampedIso(year: number, monthIndex: number, day: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return `${year}-${pad(monthIndex + 1)}-${pad(Math.min(day, lastDay))}`;
}

/**
 * Projeta o saldo futuro para 30, 60 e 90 dias cruzando:
 * - Faturas de cartão (vencidas, fechadas, aberta e futuras já parceladas)
 * - Receitas e despesas recorrentes ativas
 * - Plantões extras ainda não pagos
 * - Parcelas/juros de empréstimos ativos (a receber e a pagar)
 */
export function computeCashflowForecast(input: CashflowForecastInput): CashflowForecast {
  const {
    currentBalance,
    accounts,
    transactions,
    transfers,
    cardImports = [],
    recurring,
    shifts,
    loans,
    loanPayments,
    todayStr,
  } = input;

  const end30 = addDaysIso(todayStr, 30);
  const end60 = addDaysIso(todayStr, 60);
  const end90 = addDaysIso(todayStr, 90);

  const rawEvents: Omit<ForecastEvent, "runningBalance">[] = [];

  // 1. Faturas de cartão de crédito
  const activeCards = accounts.filter((a) => !a.archived && a.kind === "card");
  for (const card of activeCards) {
    const summary = computeCardSummary(card, transactions, transfers, todayStr, cardImports);
    for (const inv of summary.invoices) {
      if (inv.imported || inv.status === "paid" || inv.remaining <= 0.005) continue;
      if (inv.dueDate > end90) continue;
      const effectiveDate = inv.dueDate < todayStr ? todayStr : inv.dueDate;
      rawEvents.push({
        id: `card:${card.id}:${inv.key}`,
        date: effectiveDate,
        title: `Fatura ${card.name}`,
        subtitle: inv.dueDate < todayStr ? `Vencida em ${inv.dueDate.slice(8, 10)}/${inv.dueDate.slice(5, 7)}` : `Fecha ${inv.closingDate.slice(8, 10)}/${inv.closingDate.slice(5, 7)}`,
        amount: -roundMoney(inv.remaining),
        kind: "card",
      });
    }
  }

  // 2. Recorrentes (fixos e assinaturas) ao longo dos próximos ~4 meses calendário
  const [startYear, startMonth] = todayStr.split("-").map(Number);
  const baseMonthIndex = startMonth! - 1;
  for (const r of recurring) {
    if (!r.active || r.amount <= 0) continue;
    for (let offset = 0; offset <= 3; offset++) {
      const target = new Date(startYear!, baseMonthIndex + offset, 1);
      const y = target.getFullYear();
      const m = target.getMonth();
      if (offset === 0 && isRecurringAppliedInMonth(r, m, y)) continue;
      const occDate = clampedIso(y, m, r.dayOfMonth);
      // No mês atual, só considera fixos pendentes de hoje em diante ou atrasados deste mês (alocados para hoje)
      if (occDate > end90) continue;
      const effectiveDate = occDate < todayStr ? todayStr : occDate;
      if (offset > 0 && occDate < todayStr) continue;
      const signed = r.type === "income" ? roundMoney(r.amount) : -roundMoney(r.amount);
      rawEvents.push({
        id: `rec:${r.id}:${y}-${pad(m + 1)}`,
        date: effectiveDate,
        title: r.description,
        subtitle: r.type === "income" ? "Receita fixa" : r.isSubscription ? "Assinatura" : "Despesa fixa",
        amount: signed,
        kind: "recurring",
      });
    }
  }

  // 3. Plantões extras ainda não pagos
  for (const s of shifts) {
    if (s.type !== "extra" || s.isPaid || !(s.value && s.value > 0)) continue;
    const targetDate = s.expectedPayDate ?? s.date;
    if (targetDate > end90) continue;
    const effectiveDate = targetDate < todayStr ? todayStr : targetDate;
    rawEvents.push({
      id: `shift:${s.id}`,
      date: effectiveDate,
      title: `Plantão: ${s.name}`,
      subtitle: s.location || (s.date < todayStr ? "Realizado · a receber" : "Agendado"),
      amount: roundMoney(s.value),
      kind: "shift",
    });
  }

  // 4. Empréstimos ativos (a receber ou pagar)
  const todayDate = localDayStart(todayStr);
  for (const loan of loans) {
    if (loan.status !== "active") continue;
    const due = nextDue(loan, loanPayments, todayDate);
    if (!due) continue;

    const sign = loan.direction === "lend" ? 1 : -1;
    const mine = loanPayments.filter((p) => p.loanId === loan.id);

    if (loan.type === "fixed_installments") {
      const count = loan.installmentsCount || 1;
      const installment = roundMoney((loan.principalAmount * (1 + loan.interestRate / 100)) / count);
      const paidTotal = mine.reduce((s, p) => s + p.amount, 0);
      const periodsPaid = Math.floor((paidTotal + 0.01) / (installment || 1));
      const start = localDayStart(loan.startDate);

      for (let k = periodsPaid + 1; k <= count; k++) {
        const dStr = toIsoDay(addMonthsClamped(start, k));
        if (dStr > end90) break;
        const effectiveDate = dStr < todayStr ? todayStr : dStr;
        rawEvents.push({
          id: `loan:${loan.id}:${k}`,
          date: effectiveDate,
          title: `${loan.direction === "lend" ? "Receber" : "Pagar"}: ${loan.description}`,
          subtitle: `Parcela ${k}/${count}`,
          amount: roundMoney(sign * installment),
          kind: "loan",
        });
      }
    } else {
      // Juros mensais: inclui o vencimento atual (com atrasados somados) + até 2 meses seguintes na janela
      const paidPrincipal = mine.reduce((s, p) => s + p.principalPaid, 0);
      const remaining = loan.principalAmount - paidPrincipal;
      const monthlyInterest = roundMoney((remaining * loan.interestRate) / 100);
      if (monthlyInterest <= 0) continue;

      if (due.dueDate <= end90) {
        const effectiveFirst = due.dueDate < todayStr ? todayStr : due.dueDate;
        rawEvents.push({
          id: `loan:${loan.id}:due0`,
          date: effectiveFirst,
          title: `${loan.direction === "lend" ? "Juros a receber" : "Juros a pagar"}: ${loan.description}`,
          subtitle: due.overdueCount > 1 ? `${due.overdueCount} meses acumulados` : "Juros mensais",
          amount: roundMoney(sign * due.amount),
          kind: "loan",
        });
      }

      const firstDateObj = localDayStart(due.dueDate);
      const startOffset = Math.max(1, due.overdueCount);
      for (let step = startOffset; step < startOffset + 3; step++) {
        const dStr = toIsoDay(addMonthsClamped(firstDateObj, step));
        if (dStr <= todayStr || dStr > end90) continue;
        rawEvents.push({
          id: `loan:${loan.id}:due${step}`,
          date: dStr,
          title: `${loan.direction === "lend" ? "Juros a receber" : "Juros a pagar"}: ${loan.description}`,
          subtitle: "Juros mensais",
          amount: roundMoney(sign * monthlyInterest),
          kind: "loan",
        });
      }
    }
  }

  rawEvents.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);

  let running = roundMoney(currentBalance);
  let lowestPoint = { date: todayStr, balance: running };

  const events: ForecastEvent[] = rawEvents.map((ev) => {
    running = roundMoney(running + ev.amount);
    if (running < lowestPoint.balance) {
      lowestPoint = { date: ev.date, balance: running };
    }
    return { ...ev, runningBalance: running };
  });

  const buildHorizon = (days: 30 | 60 | 90, endDate: string): ForecastHorizon => {
    const within = events.filter((e) => e.date <= endDate);
    let totalInflow = 0;
    let totalOutflow = 0;
    for (const e of within) {
      if (e.amount >= 0) totalInflow = roundMoney(totalInflow + e.amount);
      else totalOutflow = roundMoney(totalOutflow + Math.abs(e.amount));
    }
    const netChange = roundMoney(totalInflow - totalOutflow);
    return {
      days,
      endDate,
      projectedBalance: roundMoney(currentBalance + netChange),
      totalInflow,
      totalOutflow,
      netChange,
      eventsCount: within.length,
    };
  };

  return {
    today: todayStr,
    currentBalance: roundMoney(currentBalance),
    horizons: [buildHorizon(30, end30), buildHorizon(60, end60), buildHorizon(90, end90)],
    events,
    lowestPoint,
  };
}
