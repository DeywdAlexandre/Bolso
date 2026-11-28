import { completeWithFile } from "./openrouter";
import type { ReceiptFile } from "./receiptAi";
import {
  buildShiftPhotoPrompt,
  parseShiftPhotoResponse,
  type ExtractedShiftItem,
} from "./shiftPhotoPrompt";

/** Envia foto, print ou PDF de uma tabela de escala para a IA e retorna os plantões extraídos. */
export async function extractShiftsFromFile(params: {
  apiKey: string;
  model: string;
  file: ReceiptFile;
  targetYearMonth: string;
  personHint?: string;
  defaultLocation?: string;
}): Promise<ExtractedShiftItem[]> {
  const prompt = buildShiftPhotoPrompt({
    targetYearMonth: params.targetYearMonth,
    personHint: params.personHint,
    defaultLocation: params.defaultLocation,
  });

  const raw = await completeWithFile({
    apiKey: params.apiKey,
    model: params.model,
    prompt,
    file: params.file,
    maxTokens: 2400,
  });

  return parseShiftPhotoResponse(raw);
}
