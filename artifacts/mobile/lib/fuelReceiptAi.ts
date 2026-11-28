import { toIsoDay } from "./format";
import { completeWithFile } from "./openrouter";
import type { ReceiptFile } from "./receiptAi";
import {
  buildFuelReceiptPrompt,
  parseFuelReceiptResponse,
  type ExtractedFuelReceipt,
} from "./fuelReceiptPrompt";
import type { FuelType } from "./types";

/** Envia foto/PDF de cupom de posto ou bomba para a IA e retorna os dados do abastecimento. */
export async function extractFuelReceipt(params: {
  apiKey: string;
  model: string;
  file: ReceiptFile;
  vehicleFuelType?: FuelType;
}): Promise<ExtractedFuelReceipt> {
  const todayStr = toIsoDay(new Date());
  const prompt = buildFuelReceiptPrompt({
    todayStr,
    vehicleFuelType: params.vehicleFuelType,
  });

  const raw = await completeWithFile({
    apiKey: params.apiKey,
    model: params.model,
    prompt,
    file: params.file,
    maxTokens: 900,
  });

  return parseFuelReceiptResponse(raw, todayStr);
}
