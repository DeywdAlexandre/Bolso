import { toIsoDay } from "./format";
import { completeWithFile } from "./openrouter";
import { buildReceiptPrompt, parseReceiptResponse, type ExtractedReceipt } from "./receiptPrompt";
import type { Account, Category } from "./types";

export type ReceiptFile = {
  dataUrl: string;
  mime: string;
  filename: string;
};

/** Envia foto ou PDF de comprovante/recibo para a IA e retorna os campos estruturados da transação. */
export async function extractReceipt(params: {
  apiKey: string;
  model: string;
  file: ReceiptFile;
  categories: Category[];
  accounts: Account[];
  hint?: string;
}): Promise<ExtractedReceipt> {
  const todayStr = toIsoDay(new Date());
  const prompt = buildReceiptPrompt({
    categories: params.categories,
    accounts: params.accounts,
    todayStr,
    hint: params.hint,
  });

  const raw = await completeWithFile({
    apiKey: params.apiKey,
    model: params.model,
    prompt,
    file: params.file,
    maxTokens: 1200,
  });

  return parseReceiptResponse(raw, {
    categories: params.categories,
    accounts: params.accounts,
    fallbackDate: todayStr,
  });
}
