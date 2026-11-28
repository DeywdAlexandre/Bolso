import { toIsoDay } from "./format";
import type { PaymentMethod } from "./types";

export type ParsedCodeResult = {
  kind: "pix" | "boleto" | "nfce";
  amount?: number;
  description: string;
  dueDate?: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  merchantName?: string;
  raw: string;
};

const BANK_NAMES: Record<string, string> = {
  "001": "Banco do Brasil",
  "033": "Santander",
  "077": "Inter",
  "104": "Caixa",
  "208": "BTG Pactual",
  "237": "Bradesco",
  "260": "Nubank",
  "290": "PagBank",
  "323": "Mercado Pago",
  "336": "C6 Bank",
  "341": "Itaú",
  "422": "Safra",
  "748": "Sicredi",
  "756": "Sicoob",
};

/**
 * Converte fator de vencimento FEBRABAN para data ISO YYYY-MM-DD.
 * Em 22/02/2025 o contador resetou de 9999 para 1000.
 */
function febrabanFactorToIso(factor: number, now: Date = new Date()): string | undefined {
  if (!Number.isFinite(factor) || factor <= 0) return undefined;
  // Base nova (a partir de 22/02/2025, fator 1000 = 2025-02-22):
  const newBase = new Date(2025, 1, 22); // local 2025-02-22
  const oldBase = new Date(1997, 9, 7); // local 1997-10-07

  const candidateNew = new Date(newBase.getFullYear(), newBase.getMonth(), newBase.getDate() + (factor - 1000));
  const candidateOld = new Date(oldBase.getFullYear(), oldBase.getMonth(), oldBase.getDate() + factor);

  // Escolhe a data mais próxima da data atual (tratando corretamente o reset de 2025).
  const diffNew = Math.abs(candidateNew.getTime() - now.getTime());
  const diffOld = Math.abs(candidateOld.getTime() - now.getTime());
  const chosen = factor >= 1000 && diffNew <= diffOld ? candidateNew : candidateOld;
  return toIsoDay(chosen);
}

/** Interpreta código de barras (44 dígitos) ou linha digitável (47 dígitos bancário / 48 convênio). */
export function parseBoletoCode(raw: string, now: Date = new Date()): ParsedCodeResult | null {
  const digits = raw.replace(/\D/g, "");

  // 1) Boleto bancário — linha digitável (47 dígitos)
  if (digits.length === 47) {
    const bankCode = digits.slice(0, 3);
    const factor = parseInt(digits.slice(33, 37), 10);
    const cents = parseInt(digits.slice(37, 47), 10);
    const amount = cents > 0 ? cents / 100 : undefined;
    const dueDate = factor > 0 ? febrabanFactorToIso(factor, now) : undefined;
    const bank = BANK_NAMES[bankCode];
    return {
      kind: "boleto",
      amount,
      dueDate,
      description: bank ? `Boleto ${bank}` : "Pagamento de Boleto",
      paymentMethod: "boleto",
      raw,
    };
  }

  // 2) Boleto bancário — código de barras (44 dígitos, começando com banco != 8)
  if (digits.length === 44 && !digits.startsWith("8")) {
    const bankCode = digits.slice(0, 3);
    const factor = parseInt(digits.slice(5, 9), 10);
    const cents = parseInt(digits.slice(9, 19), 10);
    const amount = cents > 0 ? cents / 100 : undefined;
    const dueDate = factor > 0 ? febrabanFactorToIso(factor, now) : undefined;
    const bank = BANK_NAMES[bankCode];
    return {
      kind: "boleto",
      amount,
      dueDate,
      description: bank ? `Boleto ${bank}` : "Pagamento de Boleto",
      paymentMethod: "boleto",
      raw,
    };
  }

  // 3) Convênio / Concessionária (água, luz, telefone, impostos) — 44 dígitos (barras) ou 48 dígitos (linha digitável)
  if ((digits.length === 44 || digits.length === 48) && digits.startsWith("8")) {
    const bar =
      digits.length === 48
        ? digits.slice(0, 11) + digits.slice(12, 23) + digits.slice(24, 35) + digits.slice(36, 47)
        : digits;
    const segment = bar[1];
    const idValor = bar[2];
    const cents = idValor === "6" || idValor === "8" ? parseInt(bar.slice(4, 15), 10) : 0;
    const amount = cents > 0 ? cents / 100 : undefined;
    const segLabel: Record<string, string> = {
      "1": "Prefeitura / Tributo",
      "2": "Conta de Água / Saneamento",
      "3": "Conta de Energia Elétrica",
      "4": "Conta de Telecomunicações",
      "5": "Órgão Governamental",
    };
    return {
      kind: "boleto",
      amount,
      description: segLabel[segment ?? ""] ?? "Conta / Concessionária",
      paymentMethod: "boleto",
      raw,
    };
  }

  return null;
}

/** Lê campos TLV de um payload EMV Pix (Copia e Cola / QR Code). */
function parseEmvTlv(payload: string): Map<string, string> {
  const map = new Map<string, string>();
  let idx = 0;
  while (idx + 4 <= payload.length) {
    const id = payload.slice(idx, idx + 2);
    const len = parseInt(payload.slice(idx + 2, idx + 4), 10);
    if (!Number.isFinite(len) || len < 0 || idx + 4 + len > payload.length) break;
    const value = payload.slice(idx + 4, idx + 4 + len);
    map.set(id, value);
    idx += 4 + len;
  }
  return map;
}

/** Interpreta QR Code Pix ou Pix Copia e Cola (padrão BR Code / EMV). */
export function parsePixEmvCode(raw: string): ParsedCodeResult | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("000201") || trimmed.length < 30) return null;

  const fields = parseEmvTlv(trimmed);
  const merchantAccount = fields.get("26") ?? "";
  if (!merchantAccount.toLowerCase().includes("br.gov.bcb.pix")) return null;

  const merchantName = fields.get("59")?.trim() || undefined;
  const amountStr = fields.get("54")?.trim();
  const parsedAmount = amountStr ? parseFloat(amountStr) : NaN;
  const amount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined;

  return {
    kind: "pix",
    amount,
    merchantName,
    description: merchantName ? `Pix · ${merchantName}` : "Pagamento via Pix",
    paymentMethod: "pix",
    raw: trimmed,
  };
}

/** Reconhece QR Code de NFC-e (cupom fiscal brasileiro) e extrai valor quando presente na URL. */
export function parseNfceQrUrl(raw: string): ParsedCodeResult | null {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  if (!/(nfce|sefaz|fazenda|chnfe|p=\d{44})/i.test(trimmed)) return null;

  let amount: number | undefined;
  const vnfMatch = trimmed.match(/[?&|]vNF=([\d.,]+)/i);
  if (vnfMatch?.[1]) {
    const n = parseFloat(vnfMatch[1].replace(",", "."));
    if (Number.isFinite(n) && n > 0) amount = n;
  }

  return {
    kind: "nfce",
    amount,
    description: "Compra com Cupom Fiscal (NFC-e)",
    paymentMethod: "debit",
    raw: trimmed,
  };
}

/** Identifica automaticamente Pix Copia-e-Cola/QR, Boleto (barras ou linha digitável) ou QR NFC-e. */
export function parseScannedOrPastedCode(raw: string, now: Date = new Date()): ParsedCodeResult | null {
  if (!raw || !raw.trim()) return null;
  return parsePixEmvCode(raw) ?? parseBoletoCode(raw, now) ?? parseNfceQrUrl(raw);
}
