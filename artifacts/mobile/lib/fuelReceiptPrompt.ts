import type { FuelUsed } from "./types";

export type ExtractedFuelReceipt = {
  totalCost: number;
  liters: number;
  pricePerLiter: number;
  date: string; // YYYY-MM-DD
  fuelUsed?: FuelUsed;
  station?: string;
  odometer?: number;
  notes?: string;
};

export class FuelReceiptParseError extends Error {}

const VALID_FUELS: FuelUsed[] = ["gasolina", "gasolina_aditivada", "etanol", "diesel", "gnv"];

export function buildFuelReceiptPrompt(params: { todayStr: string; vehicleFuelType?: string }): string {
  return [
    "Você é um leitor especialista de cupons fiscais de posto de combustível e fotos de bombas no Brasil.",
    "Analise a imagem ou PDF anexado e extraia os dados do abastecimento.",
    "",
    `Data de referência (hoje): ${params.todayStr}`,
    params.vehicleFuelType ? `Combustível cadastrado do veículo: ${params.vehicleFuelType}` : "",
    "",
    "Retorne APENAS um objeto JSON válido (sem markdown, sem explicações fora do JSON) no formato:",
    `{`,
    `  "totalCost": 185.50,`,
    `  "liters": 31.25,`,
    `  "pricePerLiter": 5.936,`,
    `  "date": "YYYY-MM-DD",`,
    `  "fuelUsed": "gasolina" | "gasolina_aditivada" | "etanol" | "diesel" | "gnv" | null,`,
    `  "station": "Nome curto do posto ou bandeira" | null,`,
    `  "odometer": 45210 | null,`,
    `  "notes": "observação opcional" | null`,
    `}`,
    "",
    "Regras:",
    "- Use números positivos com ponto decimal (sem R$).",
    "- Se o cupom mostrar 'GASOLINA ADITIVADA' / 'V-POWER' / 'DT CLEAN' / 'GRID', use 'gasolina_aditivada'.",
    "- Se mostrar 'GASOLINA COMUM' / 'GASOLINA C', use 'gasolina'.",
    "- Se mostrar 'ETANOL' / 'ALCOOL', use 'etanol'.",
    "- Se não houver data legível, use a data de referência.",
    "- Só preencha 'odometer' se a quilometragem (KM) aparecer claramente no cupom ou foto.",
  ]
    .filter(Boolean)
    .join("\n");
}

function toPosNum(v: unknown): number {
  if (typeof v === "number" && isFinite(v) && v > 0) return v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[^\d.,]/g, "").replace(",", "."));
    if (isFinite(n) && n > 0) return n;
  }
  return 0;
}

export function parseFuelReceiptResponse(raw: string, fallbackDate: string): ExtractedFuelReceipt {
  const cleaned = raw.replace(/```json|```/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new FuelReceiptParseError("Não foi possível ler os dados do cupom do posto.");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new FuelReceiptParseError("A IA retornou um formato inesperado ao ler o cupom.");
  }

  let totalCost = toPosNum(parsed.totalCost);
  let liters = toPosNum(parsed.liters);
  let pricePerLiter = toPosNum(parsed.pricePerLiter);

  // Calcula o terceiro valor se a IA só encontrou dois deles
  if (totalCost > 0 && liters > 0 && pricePerLiter <= 0) {
    pricePerLiter = Number((totalCost / liters).toFixed(3));
  } else if (totalCost > 0 && pricePerLiter > 0 && liters <= 0) {
    liters = Number((totalCost / pricePerLiter).toFixed(3));
  } else if (liters > 0 && pricePerLiter > 0 && totalCost <= 0) {
    totalCost = Number((liters * pricePerLiter).toFixed(2));
  }

  if (totalCost <= 0 || liters <= 0 || pricePerLiter <= 0) {
    throw new FuelReceiptParseError("Não foi possível identificar valor e litros no cupom.");
  }

  const rawDate = typeof parsed.date === "string" ? parsed.date.trim().slice(0, 10) : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : fallbackDate;

  const rawFuel = typeof parsed.fuelUsed === "string" ? parsed.fuelUsed.trim().toLowerCase() : "";
  const fuelUsed = VALID_FUELS.includes(rawFuel as FuelUsed) ? (rawFuel as FuelUsed) : undefined;

  const station =
    typeof parsed.station === "string" && parsed.station.trim().length > 0
      ? parsed.station.trim().slice(0, 60)
      : undefined;

  const rawOdo = toPosNum(parsed.odometer);
  const odometer = rawOdo >= 10 ? Math.round(rawOdo) : undefined;

  const notes =
    typeof parsed.notes === "string" && parsed.notes.trim().length > 0
      ? parsed.notes.trim().slice(0, 120)
      : undefined;

  return {
    totalCost: Number(totalCost.toFixed(2)),
    liters: Number(liters.toFixed(3)),
    pricePerLiter: Number(pricePerLiter.toFixed(3)),
    date,
    fuelUsed,
    station,
    odometer,
    notes,
  };
}
