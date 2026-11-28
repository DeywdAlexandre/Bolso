import type { Account, Loan, LoanContact, LoanPayment, PaymentMethod, Transaction } from "../../types";
import { genId, normalizeDateToNoonIso, toIsoDay } from "../../format";
import { parsePaymentMethod, resolveCashAccount } from "../../accounts";
import { nextDue } from "../../loanDue";
import { buildLoanChargeMessage, buildLoanReceiptMessage, sendWhatsAppOrShare } from "../../loanMessages";
import { generateLoanReport as generatePDF } from "../../reports";

function computeLoanSnapshot(loan: Loan, payments: LoanPayment[], today: Date) {
  const paidPrincipal = payments.reduce((s, p) => s + p.principalPaid, 0);
  const paidInterest = payments.reduce((s, p) => s + p.interestPaid, 0);
  const totalPaid = paidPrincipal + paidInterest;
  const remainingPrincipal = Math.max(0, loan.principalAmount - paidPrincipal);
  const isMonthly = loan.type === "monthly_interest";
  const contractedInterest = (loan.principalAmount * loan.interestRate) / 100;
  const currentMonthInterest = isMonthly
    ? (remainingPrincipal * loan.interestRate) / 100
    : Math.max(0, contractedInterest - paidInterest);
  const totalContracted = loan.principalAmount + contractedInterest;
  const totalRemaining =
    loan.status === "completed"
      ? 0
      : Math.max(0, isMonthly ? remainingPrincipal + currentMonthInterest : totalContracted - totalPaid);
  const due = nextDue(loan, payments, today);
  return {
    paidPrincipal,
    paidInterest,
    totalPaid,
    remainingPrincipal,
    currentMonthInterest,
    totalRemaining,
    due,
  };
}

export function buildLoanHandlers(deps: {
  loanContacts: LoanContact[];
  loans: Loan[];
  loanPayments: LoanPayment[];
  addLoanContact: (c: Omit<LoanContact, "id" | "createdAt">) => Promise<LoanContact>;
  addLoan: (l: Omit<Loan, "id" | "createdAt" | "status">) => Promise<Loan>;
  addLoanPayment: (p: Omit<LoanPayment, "id" | "createdAt">) => Promise<LoanPayment>;
  addTransactionRaw: (t: Transaction) => Promise<void>;
  accounts?: Account[];
  defaultAccountId?: string;
  pixKey?: string;
}) {
  return {
    async addLoanContact(args: { name: string; phone?: string }) {
      const contact = await deps.addLoanContact({
        name: args.name.trim(),
        phone: args.phone?.trim() || undefined,
      });
      return { ok: true, contact };
    },

    async listLoanContacts() {
      const today = new Date();
      const result = deps.loanContacts.map((c) => {
        const cLoans = deps.loans.filter((l) => l.contactId === c.id);
        let toReceive = 0;
        let toPay = 0;
        let overdueCount = 0;
        let nextDueDate: string | null = null;

        cLoans.forEach((l) => {
          if (l.status === "completed") return;
          const lPayments = deps.loanPayments.filter((p) => p.loanId === l.id);
          const snap = computeLoanSnapshot(l, lPayments, today);
          if (l.direction === "lend") toReceive += snap.totalRemaining;
          else toPay += snap.totalRemaining;
          if (snap.due) {
            if (snap.due.status === "overdue") overdueCount++;
            if (!nextDueDate || snap.due.dueDate < nextDueDate) nextDueDate = snap.due.dueDate;
          }
        });

        return {
          name: c.name,
          phone: c.phone ?? null,
          balance: toReceive - toPay,
          toReceive,
          toPay,
          overdueCount,
          nextDueDate,
        };
      });
      return { contacts: result };
    },

    async addLoan(args: {
      contactName: string;
      direction: "lend" | "borrow";
      type: "monthly_interest" | "fixed_installments";
      amount: number;
      interestRate?: number;
      description: string;
      installmentsCount?: number;
      startDate?: string;
    }) {
      const contact = deps.loanContacts.find(
        (c) =>
          c.name.toLowerCase().includes(args.contactName.toLowerCase()) ||
          args.contactName.toLowerCase().includes(c.name.toLowerCase()),
      );
      if (!contact) {
        return {
          ok: false,
          error: "Pessoa não encontrada. Você precisa adicionar o contato primeiro usando add_loan_contact.",
          availableContacts: deps.loanContacts.map((c) => c.name),
        };
      }

      const loan = await deps.addLoan({
        contactId: contact.id,
        direction: args.direction,
        type: args.type,
        description: args.description,
        principalAmount: args.amount,
        interestRate: args.interestRate ?? 0,
        installmentsCount: args.installmentsCount,
        startDate: args.startDate ? normalizeDateToNoonIso(args.startDate) : new Date().toISOString(),
      });
      return { ok: true, contact: contact.name, loan };
    },

    async listLoans(args: { contactName?: string; onlyOverdue?: boolean }) {
      const today = new Date();
      let filteredLoans = deps.loans;
      if (args.contactName) {
        const contact = deps.loanContacts.find((c) =>
          c.name.toLowerCase().includes(args.contactName!.toLowerCase()),
        );
        if (contact) {
          filteredLoans = filteredLoans.filter((l) => l.contactId === contact.id);
        }
      }

      let result = filteredLoans.map((l) => {
        const contact = deps.loanContacts.find((c) => c.id === l.contactId);
        const payments = deps.loanPayments.filter((p) => p.loanId === l.id);
        const snap = computeLoanSnapshot(l, payments, today);
        return {
          id: l.id,
          contactName: contact?.name || "Desconhecido",
          phone: contact?.phone ?? null,
          description: l.description,
          status: l.status ?? "active",
          type: l.type,
          direction: l.direction,
          amount: l.principalAmount,
          interestRate: l.interestRate,
          installmentsCount: l.installmentsCount ?? null,
          totalPaid: snap.totalPaid,
          remainingPrincipal: snap.remainingPrincipal,
          currentMonthInterest: snap.currentMonthInterest,
          balance: snap.totalRemaining,
          nextDueDate: snap.due?.dueDate ?? null,
          dueStatus: snap.due?.status ?? null,
          daysOverdue: snap.due?.daysOverdue ?? 0,
          overdueCount: snap.due?.overdueCount ?? 0,
        };
      });

      if (args.onlyOverdue) {
        result = result.filter((r) => r.dueStatus === "overdue");
      }
      return { loans: result };
    },

    async addLoanPayment(args: { loanDescription: string; amount: number; addToExtrat?: boolean; account?: string; paymentMethod?: string }) {
      const loan = deps.loans.find((l) =>
        l.description.toLowerCase().includes(args.loanDescription.toLowerCase()),
      );
      if (!loan) return { ok: false, error: "Empréstimo não encontrado. Verifique a descrição." };

      const payments = deps.loanPayments.filter((p) => p.loanId === loan.id);
      const paidPrincipal = payments.reduce((s, p) => s + p.principalPaid, 0);
      const remainingPrincipal = Math.max(0, loan.principalAmount - paidPrincipal);
      const currentInterest = (remainingPrincipal * loan.interestRate) / 100;

      const interestToPay = Math.min(args.amount, currentInterest);
      const principalToPay = Math.max(0, args.amount - interestToPay);

      const addToExtrat = args.addToExtrat !== false;
      const transactionId = genId();

      const where = resolveCashAccount(deps.accounts ?? [], args.account, deps.defaultAccountId);
      if (where.error) return { ok: false, error: where.error };
      let paymentMethod: PaymentMethod | undefined;
      if (args.paymentMethod?.trim()) {
        paymentMethod = parsePaymentMethod(args.paymentMethod);
        if (!paymentMethod) return { ok: false, error: `Forma de pagamento "${args.paymentMethod}" inválida. Use: pix, debit, cash, boleto, transfer ou other.` };
      }

      if (addToExtrat) {
        const isLend = loan.direction === "lend";
        await deps.addTransactionRaw({
          id: transactionId,
          type: isLend ? "income" : "expense",
          amount: args.amount,
          categoryId: isLend ? "cat_loan_income" : "cat_loan_expense",
          date: toIsoDay(new Date()),
          description: `${isLend ? "Recebimento" : "Pagamento"} (IA): ${loan.description}`,
          accountId: where.accountId,
          paymentMethod,
          createdAt: new Date().toISOString(),
        });
      }

      const payment = await deps.addLoanPayment({
        loanId: loan.id,
        amount: args.amount,
        interestPaid: interestToPay,
        principalPaid: principalToPay,
        date: new Date().toISOString(),
        isMainExtratEntry: addToExtrat,
        transactionId: addToExtrat ? transactionId : undefined,
      });

      const accountName = (deps.accounts ?? []).find((a) => a.id === where.accountId)?.name;
      return { ok: true, payment, account: accountName ?? null };
    },

    async sendLoanMessage(args: {
      loanDescription?: string;
      contactName?: string;
      mode?: "charge" | "receipt";
      openWhatsApp?: boolean;
    }) {
      const today = new Date();
      let loan: Loan | undefined;
      if (args.loanDescription?.trim()) {
        const q = args.loanDescription.trim().toLowerCase();
        loan = deps.loans.find((l) => l.description.toLowerCase().includes(q));
      }
      if (!loan && args.contactName?.trim()) {
        const cq = args.contactName.trim().toLowerCase();
        const contact = deps.loanContacts.find((c) => c.name.toLowerCase().includes(cq));
        if (contact) {
          loan = deps.loans.find((l) => l.contactId === contact.id && l.status !== "completed")
            ?? deps.loans.find((l) => l.contactId === contact.id);
        }
      }
      if (!loan) return { ok: false, error: "Empréstimo não encontrado. Informe loanDescription ou contactName." };

      const contact = deps.loanContacts.find((c) => c.id === loan!.contactId);
      if (!contact) return { ok: false, error: "Contato vinculado ao empréstimo não encontrado." };

      const payments = deps.loanPayments
        .filter((p) => p.loanId === loan!.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const snap = computeLoanSnapshot(loan, payments, today);

      const mode = args.mode === "receipt" ? "receipt" : "charge";
      let message: string;
      if (mode === "receipt") {
        const lastPayment = payments[0];
        if (!lastPayment) {
          return { ok: false, error: "Este empréstimo ainda não possui pagamentos registrados para gerar recibo." };
        }
        message = buildLoanReceiptMessage({
          contact,
          loan,
          payment: lastPayment,
          remainingAfter: snap.totalRemaining,
        });
      } else {
        message = buildLoanChargeMessage({
          contact,
          loan,
          totalPaid: snap.totalPaid,
          totalRemaining: snap.totalRemaining,
          nextDueDate: snap.due?.dueDate ?? null,
          pixKey: deps.pixKey,
        });
      }

      const opened = args.openWhatsApp !== false;
      if (opened) {
        try {
          await sendWhatsAppOrShare(contact.phone, message);
        } catch {
          // Em ambiente sem UI/teste, ainda devolve a mensagem pronta
        }
      }

      return {
        ok: true,
        mode,
        contact: contact.name,
        hasPhone: !!contact.phone,
        includedPixKey: !!(mode === "charge" && deps.pixKey && loan.direction === "lend"),
        message,
      };
    },

    async generateLoanReport(args: { loanDescription: string }) {
      const loan = deps.loans.find((l) =>
        l.description.toLowerCase().includes(args.loanDescription.toLowerCase()),
      );
      if (!loan) return { ok: false, error: "Empréstimo não encontrado." };

      const contact = deps.loanContacts.find((c) => c.id === loan.contactId);
      if (!contact) return { ok: false, error: "Contato não encontrado." };

      const payments = deps.loanPayments.filter((p) => p.loanId === loan.id);

      try {
        await generatePDF(loan, contact, payments);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: "Erro ao gerar PDF" };
      }
    },
  };
}
