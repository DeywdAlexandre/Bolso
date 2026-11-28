import { findAccount, parsePaymentMethod } from "./accounts";
import { findCategory } from "./ai/handlers/transaction";
import { parseDecimalPtBr } from "./format";
import type { Account, Category, PaymentMethod, TransactionType } from "./types";

export class ReceiptParseError extends Error {}

export type ExtractedReceipt = {
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  categoryId?: string;
  categoryName?: string;
  accountId?: string;
  accountName?: string;
  paymentMethod?: PaymentMethod;
  installments: number;
};

export function buildReceiptPrompt(params: {
  categories: Category[];
  accounts: Account[];
  todayStr: string;
  hint?: string;
}): string {
  const { categories, accounts, todayStr, hint } = params;
  const expCats = categories.filter((c) => c.type === "expense").map((c) => c.name).join(", ");
  const incCats = categories.filter((c) => c.type === "income").map((c) => c.name).join(", ");
  const activeAccounts = accounts
    .filter((a) => !a.archived)
    .map((a) => `${a.name} (${a.kind === "card" ? "cartão de crédito" : a.kind})`)
    .join(", ");

  return [
    "Você é um leitor preciso de comprovantes financeiros brasileiros (Pix, cupom fiscal, NFC-e, nota fiscal, boleto, recibo de cartão ou transferência).",
    `Data de referência de hoje: ${todayStr}.`,
    "Analise o comprovante anexado e devolva EXCLUSIVAMENTE um JSON válido (sem texto extra, sem explicações) no seguinte formato:",
    `{
  "type": "expense" ou "income",
  "amount": numero positivo em reais (ex: 84.90),
  "date": "YYYY-MM-DD",
  "description": "Nome curto e limpo do estabelecimento, pagador ou motivo (max 50 chars)",
  "category": "Nome EXATO de uma categoria da lista abaixo",
  "account": "Nome EXATO de uma conta da lista abaixo se identificável no comprovante/observação, senão null",
  "paymentMethod": "pix" | "debit" | "credit" | "cash" | "boleto" | "transfer" | "other" | null,
  "installments": numero inteiro de parcelas (1 se à vista)
}`,
    `Categorias de gasto disponíveis: ${expCats || "Outros"}.`,
    `Categorias de entrada disponíveis: ${incCats || "Outros"}.`,
    `Contas cadastradas do usuário: ${activeAccounts || "nenhuma"}.`,
    hint?.trim() ? `Observação adicional do usuário: "${hint.trim()}"` : "",
    "Regras:",
    "- Se for Pix enviado, compra, pagamento de boleto ou cupom fiscal -> type = \"expense\".",
    "- Se for Pix recebido, salário, estorno ou depósito recebido -> type = \"income\".",
    "- Use o valor TOTAL pago (com descontos aplicados, se houver).",
    "- Se a data não estiver legível no documento, use a data de referência de hoje.",
    "- Responda SOMENTE o objeto JSON.",
  ]
    .filter(Boolean)
    .join("\n");
}

function extractJsonObject(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new ReceiptParseError("Não foi possível ler os dados do comprovante.");
  }
  return cleaned.slice(start, end + 1);
}

function normalizeIsoDate(raw: unknown, fallbackDate: string): string {
  if (typeof raw !== "string") return fallbackDate;
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return fallbackDate;
}

export function parseReceiptResponse(
  raw: string,
  deps: { categories: Category[]; accounts: Account[]; fallbackDate: string },
): ExtractedReceipt {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(extractJsonObject(raw)) as Record<string, unknown>;
  } catch (err) {
    if (err instanceof ReceiptParseError) throw err;
    throw new ReceiptParseError("A IA não retornou um JSON válido para este comprovante.");
  }

  const rawAmount = obj.amount;
  const amount =
    typeof rawAmount === "number"
      ? Math.round(rawAmount * 100) / 100
      : typeof rawAmount === "string"
        ? parseDecimalPtBr(rawAmount)
        : 0;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ReceiptParseError("Não consegui identificar o valor no comprovante. Tente uma foto mais nítida.");
  }

  const type: TransactionType = obj.type === "income" ? "income" : "expense";
  const date = normalizeIsoDate(obj.date, deps.fallbackDate);
  const description =
    typeof obj.description === "string" && obj.description.trim()
      ? obj.description.trim().slice(0, 80)
      : type === "income"
        ? "Recebimento"
        : "Compra";

  const catRaw = typeof obj.category === "string" ? obj.category : "";
  const cat = catRaw ? findCategory(deps.categories, catRaw, type) : undefined;

  const accRaw = typeof obj.account === "string" ? obj.account : "";
  const acc = accRaw ? findAccount(deps.accounts, accRaw) : undefined;

  let paymentMethod =
    typeof obj.paymentMethod === "string" ? parsePaymentMethod(obj.paymentMethod) : undefined;
  if (acc?.kind === "card") paymentMethod = "credit";
  else if (acc && paymentMethod === "credit") paymentMethod = undefined;

  const rawInst = Number(obj.installments);
  const installments =
    Number.isFinite(rawInst) && rawInst >= 2 && rawInst <= 48 ? Math.floor(rawInst) : 1;

  return {
    type,
    amount,
    date,
    description,
    categoryId: cat?.id,
    categoryName: cat?.name,
    accountId: acc?.id,
    accountName: acc?.name,
    paymentMethod,
    installments,
  };
}
