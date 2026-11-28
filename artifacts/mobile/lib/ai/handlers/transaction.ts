import { findAccount, parsePaymentMethod, validateTransfer, type BalanceSummary } from "../../accounts";
import { planInstallments } from "../../cards";
import { isRecurringAppliedInMonth } from "../../recurring";
import {
  categoryBreakdown,
  inPeriod,
  monthlySeries,
  periodInsights,
  previousPeriod,
  topTransactions,
  totalsOf,
  type AnalysisPeriod,
} from "../../spendingAnalysis";
import type {
  Account,
  AccountKind,
  Category,
  PaymentMethod,
  Recurring,
  Transaction,
  TransactionType,
  Transfer,
} from "../../types";
import { genId, getRecentTransactions, isoDayOf, normalizeDateToNoonIso, todayIso, toIsoDay } from "../../format";
import type {
  AddAccountArgs,
  AddCategoryArgs,
  AddRecurringArgs,
  AddTransactionArgs,
  ApplyRecurringArgs,
  CorrectAccountBalanceArgs,
  DeleteTransactionArgs,
  ListTransactionsArgs,
  ManageRecurringArgs,
  SpendingAnalysisArgs,
  SummaryArgs,
  TransferArgs,
  UpdateTransactionArgs,
} from "../toolTypes";

export function findCategory(categories: Category[], name: string, type: TransactionType): Category | undefined {
  const norm = name.trim().toLowerCase();
  return (
    categories.find((c) => c.type === type && c.name.toLowerCase() === norm) ||
    categories.find((c) => c.type === type && c.name.toLowerCase().includes(norm)) ||
    categories.find((c) => c.type === type && c.id.toLowerCase().includes(norm))
  );
}

const DEFAULT_ACCOUNT_COLORS: Record<AccountKind, string> = {
  bank: "#6366F1",
  wallet: "#22C55E",
  savings: "#06B6D4",
  card: "#8B5CF6",
};

export function buildTransactionHandlers(deps: {
  transactions: Transaction[];
  categories: Category[];
  recurring?: Recurring[];
  addTransaction: (t: Transaction) => Promise<void>;
  updateTransaction?: (id: string, patch: Partial<Transaction>) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  addRecurring: (r: Recurring) => Promise<void>;
  updateRecurring?: (id: string, patch: Partial<Recurring>) => Promise<void>;
  removeRecurring?: (id: string) => Promise<void>;
  applyRecurring?: (id: string) => Promise<void>;
  addAccount?: (input: {
    name: string;
    kind: AccountKind;
    color: string;
    balance: number;
    closingDay?: number;
    dueDay?: number;
    creditLimit?: number;
  }) => Promise<Account>;
  correctAccountBalance?: (id: string, desired: number) => Promise<void>;
  addCategory?: (input: Omit<Category, "id">) => Promise<Category>;
  accounts: Account[];
  balances: BalanceSummary;
  /** Resumo dos cartões (fatura atual, dívida, parcelas) para list_accounts. */
  cardSummaries?: () => unknown[];
  addTransfer: (t: Omit<Transfer, "id" | "createdAt">) => Promise<Transfer>;
  /** Conta usada quando o usuário não diz qual (só se ainda estiver ativa). */
  defaultAccountId?: string;
}) {
  const activeAccounts = () => deps.accounts.filter((a) => !a.archived);

  /** Conta pedida pelo nome; sem nome, a padrão. Erro se o nome não existir ou a forma for inválida. */
  function resolveAccountAndMethod(
    accountName: string | undefined,
    method: string | undefined,
  ): { accountId?: string; paymentMethod?: PaymentMethod; error?: string } {
    let accountId: string | undefined;
    if (accountName?.trim()) {
      const found = findAccount(deps.accounts, accountName);
      if (!found) {
        const names = activeAccounts().map((a) => a.name).join(", ") || "nenhuma conta cadastrada";
        return { error: `Conta "${accountName}" não encontrada. Contas disponíveis: ${names}.` };
      }
      accountId = found.id;
    } else if (deps.defaultAccountId && activeAccounts().some((a) => a.id === deps.defaultAccountId)) {
      accountId = deps.defaultAccountId;
    }

    let paymentMethod: PaymentMethod | undefined;
    if (method?.trim()) {
      paymentMethod = parsePaymentMethod(method);
      if (!paymentMethod) return { error: `Forma de pagamento "${method}" inválida. Use: pix, debit, cash, boleto, transfer ou other.` };
    }
    return { accountId, paymentMethod };
  }

  const accountName = (id: string | undefined) => (id ? deps.accounts.find((a) => a.id === id)?.name : undefined);

  const findRecurringTarget = (id?: string, description?: string) => {
    const list = deps.recurring ?? [];
    if (id) {
      const found = list.find((r) => r.id === id);
      return found ? { item: found } : { error: "Recorrência não encontrada pelo ID." };
    }
    const q = description?.trim().toLowerCase();
    if (!q) return { error: "Informe o id ou a descrição da recorrência/assinatura." };
    const exact = list.find((r) => r.description.toLowerCase() === q);
    if (exact) return { item: exact };
    const matches = list.filter((r) => r.description.toLowerCase().includes(q));
    if (matches.length === 0) return { error: `Nenhuma recorrência encontrada com "${description}".` };
    if (matches.length > 1) {
      return {
        error: `Mais de uma recorrência encontrada: ${matches.map((m) => `${m.description} (dia ${m.dayOfMonth}, R$ ${m.amount})`).join(", ")}. Especifique melhor.`,
      };
    }
    return { item: matches[0]! };
  };

  return {
    async addTransaction(args: AddTransactionArgs) {
      if (!args || typeof args.amount !== "number" || args.amount <= 0) {
        return { ok: false, error: "amount inválido" };
      }
      const cat = findCategory(deps.categories, args.category || "", args.type);
      if (!cat) {
        const list = deps.categories
          .filter((c) => c.type === args.type)
          .map((c) => c.name)
          .join(", ");
        return { ok: false, error: `Categoria não encontrada. Categorias de ${args.type === "income" ? "entrada" : "gasto"}: ${list}` };
      }
      const date = args.date ? normalizeDateToNoonIso(args.date) : todayIso();
      const where = resolveAccountAndMethod(args.account, args.paymentMethod);
      if (where.error) return { ok: false, error: where.error };
      const onCard = deps.accounts.find((a) => a.id === where.accountId)?.kind === "card";
      if (onCard) where.paymentMethod = "credit";
      else if (where.paymentMethod === "credit") where.paymentMethod = undefined;

      const count = Math.floor(args.installments ?? 1);
      if (count > 1) {
        if (!onCard || args.type !== "expense") {
          return { ok: false, error: "Parcelamento só vale para compras (gastos) em uma conta de cartão de crédito." };
        }
        const groupId = "ig_" + genId();
        const baseName = args.description?.trim() || cat.name;
        const day = args.date ? isoDayOf(args.date) || isoDayOf(date) : isoDayOf(date);
        const created: Transaction[] = [];
        for (const p of planInstallments(args.amount, count, day)) {
          const part: Transaction = {
            id: genId(),
            type: "expense",
            amount: p.amount,
            categoryId: cat.id,
            description: `${baseName} (${p.index}/${p.total})`,
            date: normalizeDateToNoonIso(p.date),
            accountId: where.accountId,
            paymentMethod: "credit",
            installmentGroupId: groupId,
            installmentIndex: p.index,
            installmentTotal: p.total,
            createdAt: new Date().toISOString(),
          };
          await deps.addTransaction(part);
          created.push(part);
        }
        return { ok: true, installments: created.length, installmentAmount: created[0]!.amount, total: args.amount, accountName: accountName(where.accountId) };
      }
      const tx: Transaction = {
        id: genId(),
        type: args.type,
        amount: args.amount,
        categoryId: cat.id,
        description: args.description?.trim() || cat.name,
        date,
        accountId: where.accountId,
        paymentMethod: where.paymentMethod,
        createdAt: new Date().toISOString(),
      };
      await deps.addTransaction(tx);
      return { ok: true, transaction: tx, accountName: accountName(tx.accountId) ?? "Sem conta" };
    },

    async updateTransaction(args: UpdateTransactionArgs) {
      if (!deps.updateTransaction) {
        return { ok: false, error: "Edição de transações não configurada." };
      }
      let target: Transaction | undefined;
      if (args.id) {
        target = deps.transactions.find((t) => t.id === args.id);
      } else if (args.searchDescription?.trim()) {
        const q = args.searchDescription.trim().toLowerCase();
        const matches = deps.transactions.filter((t) => t.description.toLowerCase().includes(q));
        if (matches.length === 0) return { ok: false, error: `Transação "${args.searchDescription}" não encontrada.` };
        if (matches.length > 1) {
          return {
            ok: false,
            error: `Múltiplas transações encontradas: ${matches.slice(0, 5).map((m) => `${m.description} (R$ ${m.amount}, ${m.date.slice(0, 10)}, id: ${m.id})`).join("; ")}. Informe o id ou mais detalhes.`,
          };
        }
        target = matches[0];
      }
      if (!target) return { ok: false, error: "Transação não encontrada. Informe id ou searchDescription." };

      const patch: Partial<Transaction> = {};
      const nextType = args.type ?? target.type;
      if (args.type) patch.type = args.type;
      if (args.amount !== undefined) {
        if (args.amount <= 0) return { ok: false, error: "amount deve ser maior que zero." };
        patch.amount = args.amount;
      }
      if (args.description?.trim()) patch.description = args.description.trim();
      if (args.date) patch.date = normalizeDateToNoonIso(args.date);
      if (args.category?.trim()) {
        const cat = findCategory(deps.categories, args.category, nextType);
        if (!cat) {
          const list = deps.categories.filter((c) => c.type === nextType).map((c) => c.name).join(", ");
          return { ok: false, error: `Categoria "${args.category}" não encontrada. Disponíveis: ${list}` };
        }
        patch.categoryId = cat.id;
      }
      if (args.account?.trim()) {
        const acc = findAccount(deps.accounts, args.account);
        if (!acc) {
          const names = activeAccounts().map((a) => a.name).join(", ");
          return { ok: false, error: `Conta "${args.account}" não encontrada. Disponíveis: ${names}.` };
        }
        patch.accountId = acc.id;
        if (acc.kind === "card") patch.paymentMethod = "credit";
      }
      if (args.paymentMethod?.trim()) {
        const pm = parsePaymentMethod(args.paymentMethod);
        if (!pm) return { ok: false, error: `Forma de pagamento "${args.paymentMethod}" inválida.` };
        patch.paymentMethod = pm;
      }

      await deps.updateTransaction(target.id, patch);
      return { ok: true, id: target.id, updated: { ...target, ...patch } };
    },

    async transferBetweenAccounts(args: TransferArgs) {
      const from = findAccount(deps.accounts, args?.from);
      const to = findAccount(deps.accounts, args?.to);
      const names = activeAccounts().map((a) => a.name).join(", ") || "nenhuma conta cadastrada";
      if (!from) return { ok: false, error: `Conta de origem "${args?.from}" não encontrada. Contas disponíveis: ${names}.` };
      if (!to) return { ok: false, error: `Conta de destino "${args?.to}" não encontrada. Contas disponíveis: ${names}.` };
      const error = validateTransfer(deps.accounts, { fromAccountId: from.id, toAccountId: to.id, amount: args.amount });
      if (error) return { ok: false, error };
      const transfer = await deps.addTransfer({
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: args.amount,
        date: args.date ? normalizeDateToNoonIso(args.date) : todayIso(),
        note: args.note?.trim() || undefined,
      });
      return { ok: true, transfer, from: from.name, to: to.name };
    },

    async listAccounts() {
      return {
        hasAccounts: deps.balances.hasAccounts,
        accounts: deps.balances.accounts.map(({ account, balance }) => ({
          name: account.name,
          kind: account.kind,
          balance,
          isDefault: account.id === deps.defaultAccountId,
        })),
        cards: deps.cardSummaries?.() ?? [],
        unassigned: deps.balances.unassigned,
        total: deps.balances.total,
        note: deps.balances.hasAccounts
          ? undefined
          : "O usuário ainda não cadastrou contas (Configurações → Bancos e carteira). O total é o saldo geral acumulado.",
      };
    },

    async addAccount(args: AddAccountArgs) {
      if (!deps.addAccount) return { ok: false, error: "Criação de contas não configurada." };
      const name = args.name?.trim();
      if (!name) return { ok: false, error: "Informe o nome da conta ou cartão." };
      const kind: AccountKind = args.kind ?? "bank";
      if (kind === "card") {
        if (!args.closingDay || !args.dueDay) {
          return { ok: false, error: "Para cartão de crédito, informe o dia de fechamento (closingDay) e vencimento (dueDay)." };
        }
      }
      const created = await deps.addAccount({
        name,
        kind,
        color: args.color?.trim() || DEFAULT_ACCOUNT_COLORS[kind],
        balance: Number.isFinite(args.balance) ? args.balance! : 0,
        closingDay: args.closingDay,
        dueDay: args.dueDay,
        creditLimit: args.creditLimit,
      });
      return { ok: true, account: created };
    },

    async correctAccountBalance(args: CorrectAccountBalanceArgs) {
      if (!deps.correctAccountBalance) return { ok: false, error: "Ajuste de saldo não configurado." };
      const acc = findAccount(deps.accounts, args.account);
      if (!acc) {
        const names = activeAccounts().map((a) => a.name).join(", ") || "nenhuma conta";
        return { ok: false, error: `Conta "${args.account}" não encontrada. Contas disponíveis: ${names}.` };
      }
      if (!Number.isFinite(args.desiredBalance)) {
        return { ok: false, error: "desiredBalance inválido." };
      }
      await deps.correctAccountBalance(acc.id, args.desiredBalance);
      return { ok: true, account: acc.name, newBalance: args.desiredBalance };
    },

    async listTransactions(args: ListTransactionsArgs) {
      let list = [...deps.transactions];
      if (args.type && args.type !== "all") list = list.filter((t) => t.type === args.type);
      if (args.category) {
        const cat = deps.categories.find((c) => c.name.toLowerCase() === args.category!.toLowerCase());
        if (cat) list = list.filter((t) => t.categoryId === cat.id);
      }
      if (args.account) {
        const acc = findAccount(deps.accounts, args.account);
        if (!acc) return { transactions: [], total: 0, error: `Conta "${args.account}" não encontrada.` } as never;
        list = list.filter((t) => t.accountId === acc.id);
      }
      const limit = args.limit ?? 20;
      if (args.month || args.year) {
        const todayStr = toIsoDay(new Date());
        const [currY, currM] = todayStr.split("-").map(Number);
        const targetMonth = args.month ?? currM;
        const targetYear = args.year ?? currY;
        list = list.filter((t) => {
          const [y, m] = t.date.slice(0, 10).split("-").map(Number);
          if (args.month && args.year) return y === targetYear && m === targetMonth;
          if (args.month) return m === targetMonth;
          return y === targetYear;
        });
        list.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || "").localeCompare(a.createdAt || ""));
      } else {
        list = getRecentTransactions(list, limit);
      }
      const sliced = list.slice(0, limit);
      const enriched = sliced.map((t) => ({
        ...t,
        categoryName: deps.categories.find((c) => c.id === t.categoryId)?.name ?? "?",
        accountName: accountName(t.accountId) ?? "Sem conta",
      }));
      return { transactions: enriched, total: list.length };
    },

    async getSummary(args: SummaryArgs) {
      const todayStr = toIsoDay(new Date());
      const [currY, currM] = todayStr.split("-").map(Number);
      const targetMonth = args.month ?? currM;
      const targetYear = args.year ?? currY;
      const period = args.month ? `${String(targetMonth).padStart(2, "0")}/${targetYear}` : `${targetYear}`;

      let list = deps.transactions;
      if (args.month) {
        list = list.filter((t) => {
          const [y, m] = t.date.slice(0, 10).split("-").map(Number);
          return y === targetYear && m === targetMonth;
        });
      } else {
        list = list.filter((t) => {
          const [y] = t.date.slice(0, 10).split("-").map(Number);
          return y === targetYear;
        });
      }

      const income = list.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
      const expense = list.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

      const byCatMap = new Map<string, number>();
      for (const t of list) {
        const cat = deps.categories.find((c) => c.id === t.categoryId);
        if (!cat) continue;
        const key = `${cat.type}:${cat.name}`;
        byCatMap.set(key, (byCatMap.get(key) ?? 0) + t.amount);
      }
      const byCategory = Array.from(byCatMap.entries())
        .map(([k, total]) => {
          const [type, name] = k.split(":");
          return { category: name!, type: type as TransactionType, total };
        })
        .sort((a, b) => b.total - a.total);

      return { period, income, expense, balance: income - expense, byCategory };
    },

    async getSpendingAnalysis(args?: SpendingAnalysisArgs) {
      const now = new Date();
      const mode = args?.mode === "year" ? "year" : "month";
      const month = args?.month ? args.month - 1 : now.getMonth();
      const year = args?.year ?? now.getFullYear();
      const p: AnalysisPeriod = { mode, month, year };
      const prevP = previousPeriod(p);

      const currTxs = inPeriod(deps.transactions, p);
      const prevTxs = inPeriod(deps.transactions, prevP);
      const totals = totalsOf(currTxs);
      const prevTotals = totalsOf(prevTxs);
      const expenseCategories = categoryBreakdown(currTxs, prevTxs, deps.categories, "expense");
      const incomeCategories = categoryBreakdown(currTxs, prevTxs, deps.categories, "income");
      const insights = periodInsights(currTxs, p, now);
      const series = monthlySeries(deps.transactions, { month, year }, 6);
      const biggestExpenses = topTransactions(currTxs, "expense", null, deps.categories, 5).map((t) => ({
        description: t.description,
        amount: t.amount,
        date: t.date.slice(0, 10),
        category: deps.categories.find((c) => c.id === t.categoryId)?.name ?? "Sem categoria",
      }));

      return {
        ok: true,
        period: mode === "year" ? `${year}` : `${String(month + 1).padStart(2, "0")}/${year}`,
        totals,
        previousTotals: prevTotals,
        expenseDeltaPct:
          prevTotals.expense > 0 ? Math.round(((totals.expense - prevTotals.expense) / prevTotals.expense) * 100) : null,
        avgExpensePerDay: insights.avgPerDay,
        topSpendingDay: insights.topDay,
        expenseByCategory: expenseCategories.map((c) => ({
          category: c.name,
          amount: c.amount,
          sharePct: Math.round(c.share * 100),
          previous: c.previous,
          deltaPct: c.deltaPct !== null ? Math.round(c.deltaPct) : null,
        })),
        incomeByCategory: incomeCategories.map((c) => ({
          category: c.name,
          amount: c.amount,
          sharePct: Math.round(c.share * 100),
        })),
        biggestExpenses,
        last6Months: series,
      };
    },

    async getCategories() {
      return {
        income: deps.categories.filter((c) => c.type === "income").map((c) => ({ id: c.id, name: c.name })),
        expense: deps.categories.filter((c) => c.type === "expense").map((c) => ({ id: c.id, name: c.name })),
      };
    },

    async addCategory(args: AddCategoryArgs) {
      if (!deps.addCategory) return { ok: false, error: "Criação de categorias não configurada." };
      const name = args.name?.trim();
      if (!name) return { ok: false, error: "Informe o nome da categoria." };
      const existing = deps.categories.find(
        (c) => c.type === args.type && c.name.toLowerCase() === name.toLowerCase(),
      );
      if (existing) return { ok: false, error: `A categoria "${existing.name}" já existe.` };
      const created = await deps.addCategory({
        name,
        type: args.type,
        icon: args.icon?.trim() || (args.type === "income" ? "trending-up" : "tag"),
        color: args.color?.trim() || (args.type === "income" ? "#22C55E" : "#6366F1"),
      });
      return { ok: true, category: created };
    },

    async listRecurring() {
      const now = new Date();
      const month = now.getMonth();
      const year = now.getFullYear();
      const items = (deps.recurring ?? []).map((r) => ({
        id: r.id,
        description: r.description,
        type: r.type,
        amount: r.amount,
        dayOfMonth: r.dayOfMonth,
        active: r.active,
        isSubscription: !!r.isSubscription,
        autoApply: !!r.autoApply,
        appliedThisMonth: isRecurringAppliedInMonth(r, month, year),
        category: deps.categories.find((c) => c.id === r.categoryId)?.name ?? "?",
        account: accountName(r.accountId) ?? "Sem conta",
      }));

      const active = items.filter((i) => i.active);
      return {
        ok: true,
        items,
        summary: {
          activeCount: active.length,
          monthlyExpenses: active.filter((i) => i.type === "expense").reduce((s, i) => s + i.amount, 0),
          monthlyIncome: active.filter((i) => i.type === "income").reduce((s, i) => s + i.amount, 0),
          subscriptionsCount: active.filter((i) => i.isSubscription).length,
          subscriptionsTotal: active.filter((i) => i.isSubscription).reduce((s, i) => s + i.amount, 0),
          pendingThisMonthCount: active.filter((i) => !i.appliedThisMonth).length,
        },
      };
    },

    async addRecurring(args: AddRecurringArgs) {
      if (!args || typeof args.amount !== "number" || args.amount <= 0) {
        return { ok: false, error: "amount inválido" };
      }
      if (!args.dayOfMonth || args.dayOfMonth < 1 || args.dayOfMonth > 31) {
        return { ok: false, error: "dayOfMonth deve ser entre 1 e 31" };
      }
      const cat = findCategory(deps.categories, args.category || "", args.type);
      if (!cat) return { ok: false, error: "Categoria não encontrada" };
      const where = resolveAccountAndMethod(args.account, args.paymentMethod);
      if (where.error) return { ok: false, error: where.error };
      const r: Recurring = {
        id: genId(),
        type: args.type,
        amount: args.amount,
        categoryId: cat.id,
        description: args.description?.trim() || cat.name,
        dayOfMonth: args.dayOfMonth,
        active: true,
        isSubscription: args.isSubscription,
        autoApply: args.autoApply,
        accountId: where.accountId,
        paymentMethod: where.paymentMethod,
        createdAt: new Date().toISOString(),
      };
      await deps.addRecurring(r);
      return { ok: true, recurring: r };
    },

    async applyRecurring(args: ApplyRecurringArgs) {
      if (!deps.applyRecurring) return { ok: false, error: "Aplicação de recorrências não configurada." };
      const found = findRecurringTarget(args.id, args.description);
      if ("error" in found) return { ok: false, error: found.error };
      const now = new Date();
      if (isRecurringAppliedInMonth(found.item, now.getMonth(), now.getFullYear())) {
        return { ok: false, error: `"${found.item.description}" já foi lançada neste mês.` };
      }
      await deps.applyRecurring(found.item.id);
      return { ok: true, applied: found.item.description, amount: found.item.amount, type: found.item.type };
    },

    async manageRecurring(args: ManageRecurringArgs) {
      const found = findRecurringTarget(args.id, args.description);
      if ("error" in found) return { ok: false, error: found.error };
      const target = found.item;

      if (args.action === "delete") {
        if (!deps.removeRecurring) return { ok: false, error: "Exclusão de recorrências não configurada." };
        await deps.removeRecurring(target.id);
        return { ok: true, action: "deleted", description: target.description };
      }

      if (!deps.updateRecurring) return { ok: false, error: "Atualização de recorrências não configurada." };
      const patch: Partial<Recurring> = {};
      if (args.action === "pause") patch.active = false;
      if (args.action === "resume") patch.active = true;
      if (args.amount !== undefined && args.amount > 0) patch.amount = args.amount;
      if (args.dayOfMonth !== undefined && args.dayOfMonth >= 1 && args.dayOfMonth <= 31) {
        patch.dayOfMonth = args.dayOfMonth;
      }
      if (args.autoApply !== undefined) patch.autoApply = args.autoApply;
      if (args.isSubscription !== undefined) patch.isSubscription = args.isSubscription;

      await deps.updateRecurring(target.id, patch);
      return { ok: true, action: args.action, description: target.description, updated: { ...target, ...patch } };
    },

    async deleteTransaction(args: DeleteTransactionArgs) {
      if (args.id) {
        await deps.removeTransaction(args.id);
        return { ok: true, deleted: 1 };
      }
      if (args.description) {
        const norm = args.description.toLowerCase();
        const found = deps.transactions.filter((t) => t.description.toLowerCase().includes(norm));
        if (found.length === 0) return { ok: false, error: "Transação não encontrada" };
        if (found.length > 1) {
          return { ok: false, error: `Múltiplas transações encontradas: ${found.map((f) => `${f.description} (R$ ${f.amount})`).join(", ")}. Forneça mais detalhes.` };
        }
        await deps.removeTransaction(found[0].id);
        return { ok: true, deleted: 1 };
      }
      return { ok: false, error: "Forneça id ou descrição" };
    },
  };
}
