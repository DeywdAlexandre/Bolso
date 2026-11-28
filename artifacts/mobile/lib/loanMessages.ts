import { formatCurrency, formatDate } from "./format";
import type { Loan, LoanContact, LoanPayment } from "./types";

/** Normaliza telefone brasileiro para formato internacional do WhatsApp (ex.: 5511999998888). */
export function formatWhatsappPhone(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  return `55${digits}`;
}

/** Gera mensagem educada de lembrete/cobrança para enviar via WhatsApp. */
export function buildLoanChargeMessage(params: {
  contact: Pick<LoanContact, "name">;
  loan: Pick<Loan, "description" | "direction" | "principalAmount" | "interestRate" | "type" | "installmentsCount">;
  totalPaid: number;
  totalRemaining: number;
  nextDueDate?: string | null;
  pixKey?: string;
}): string {
  const firstName = params.contact.name.trim().split(/\s+/)[0] || params.contact.name;
  const lines = [
    `Olá ${firstName}, tudo bem?`,
    "",
    `Passando para compartilhar o resumo do combinado (${params.loan.description}):`,
    `• Já pago: ${formatCurrency(params.totalPaid)}`,
    `• Saldo em aberto: ${formatCurrency(Math.max(0, params.totalRemaining))}`,
  ];

  if (params.nextDueDate) {
    lines.push(`• Próximo vencimento: ${formatDate(params.nextDueDate)}`);
  }
  if (params.pixKey?.trim() && params.loan.direction === "lend") {
    lines.push("", `Chave Pix para acerto: ${params.pixKey.trim()}`);
  }
  lines.push("", "Qualquer dúvida, estou à disposição!");
  return lines.join("\n");
}

/** Gera recibo curto de pagamento para enviar via WhatsApp após registrar um valor. */
export function buildLoanReceiptMessage(params: {
  contact: Pick<LoanContact, "name">;
  loan: Pick<Loan, "description">;
  payment: Pick<LoanPayment, "amount" | "date">;
  remainingAfter: number;
}): string {
  const firstName = params.contact.name.trim().split(/\s+/)[0] || params.contact.name;
  const lines = [
    `Olá ${firstName}! Confirmando o recebimento referente a "${params.loan.description}":`,
    `• Valor registrado: ${formatCurrency(params.payment.amount)}`,
    `• Data: ${formatDate(params.payment.date)}`,
    params.remainingAfter <= 0.01
      ? "• Situação: Quitada! Muito obrigado."
      : `• Saldo restante: ${formatCurrency(params.remainingAfter)}`,
  ];
  return lines.join("\n");
}

/** Abre o WhatsApp direto com a mensagem preenchida (ou abre o Share nativo se não houver telefone). */
export async function sendWhatsAppOrShare(phone: string | undefined, message: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Linking, Share } = require("react-native") as typeof import("react-native");
  const normalized = formatWhatsappPhone(phone);
  if (normalized) {
    const url = `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // Fallback para Share nativo
    }
  }
  try {
    await Share.share({ message });
  } catch {
    // cancelado
  }
}
