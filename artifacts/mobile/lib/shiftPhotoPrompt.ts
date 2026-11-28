import { normalizeTime } from "./shifts";

export type ExtractedShiftItem = {
  date: string; // YYYY-MM-DD
  name: string;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  type: "ordinary" | "extra";
  location?: string;
  value?: number;
  notes?: string;
};

export class ShiftPhotoParseError extends Error {}

export function buildShiftPhotoPrompt(params: {
  targetYearMonth: string; // YYYY-MM
  personHint?: string;
  defaultLocation?: string;
}): string {
  return [
    "Você é um leitor especialista de escalas de plantão e tabelas de serviço (saúde, hospitais, segurança, turnos) no Brasil.",
    "Analise a foto, print ou PDF da escala anexada e extraia TODOS os plantões encontrados.",
    "",
    `Mês/ano de referência (caso só apareça o número do dia): ${params.targetYearMonth}`,
    params.personHint
      ? `IMPORTANTE: Esta escala tem várias pessoas. Extraia APENAS os plantões da linha/coluna pertencente a "${params.personHint}".`
      : "Extraia os plantões visíveis para o profissional principal da escala.",
    params.defaultLocation ? `Local padrão (se não estiver escrito na imagem): ${params.defaultLocation}` : "",
    "",
    "Retorne APENAS um JSON válido (sem markdown, sem comentários fora do JSON) no formato:",
    `{`,
    `  "shifts": [`,
    `    {`,
    `      "date": "YYYY-MM-DD",`,
    `      "name": "Plantão Diurno",`,
    `      "startTime": "07:00",`,
    `      "endTime": "19:00",`,
    `      "type": "ordinary" | "extra",`,
    `      "location": "Hospital / Setor" | null,`,
    `      "value": 0 | null,`,
    `      "notes": "observação opcional" | null`,
    `    }`,
    `  ]`,
    `}`,
    "",
    "Convenções comuns em escalas brasileiras:",
    "- 'D', 'SD', 'MT', 'DIURNO', '12D' geralmente significam 07:00 às 19:00.",
    "- 'N', 'SN', 'NOTURNO', '12N' geralmente significam 19:00 às 07:00.",
    "- '24h', 'P24', 'DN' significam 07:00 às 07:00 (ou 08:00 às 08:00 se indicado).",
    "- 'M' (manhã) = 07:00 às 13:00; 'T' (tarde) = 13:00 às 19:00.",
    "- 'F', 'FOLGA', 'DSR', 'FE' são folgas — NÃO inclua folgas na lista.",
    "- Se mencionar 'EXTRA', 'HE', 'COBERTURA' ou tiver valor em reais, use type='extra'; caso contrário 'ordinary'.",
    "- Retorne datas sempre em YYYY-MM-DD e horários em HH:MM (24h).",
  ]
    .filter(Boolean)
    .join("\n");
}

export function parseShiftPhotoResponse(raw: string): ExtractedShiftItem[] {
  const cleaned = raw.replace(/```json|```/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new ShiftPhotoParseError("Não foi possível identificar uma escala válida nesta imagem/PDF.");
  }

  let parsed: { shifts?: unknown[] };
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new ShiftPhotoParseError("A IA retornou um formato inesperado ao ler a escala.");
  }

  if (!Array.isArray(parsed.shifts)) {
    throw new ShiftPhotoParseError("Nenhum plantão foi encontrado nesta imagem/PDF.");
  }

  const out: ExtractedShiftItem[] = [];
  for (const item of parsed.shifts) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const date = typeof rec.date === "string" ? rec.date.trim().slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    const startTime = normalizeTime(String(rec.startTime ?? "")) ?? "07:00";
    let endTime = normalizeTime(String(rec.endTime ?? "")) ?? "19:00";
    if (startTime === endTime) endTime = startTime === "07:00" ? "19:00" : "07:00";

    const name =
      typeof rec.name === "string" && rec.name.trim()
        ? rec.name.trim().slice(0, 60)
        : "Plantão";
    const type: "ordinary" | "extra" = rec.type === "extra" ? "extra" : "ordinary";
    const location =
      typeof rec.location === "string" && rec.location.trim()
        ? rec.location.trim().slice(0, 60)
        : undefined;
    const rawVal = typeof rec.value === "number" ? rec.value : Number(rec.value);
    const value = type === "extra" && isFinite(rawVal) && rawVal > 0 ? Number(rawVal.toFixed(2)) : undefined;
    const notes =
      typeof rec.notes === "string" && rec.notes.trim()
        ? rec.notes.trim().slice(0, 120)
        : undefined;

    out.push({ date, name, startTime, endTime, type, location, value, notes });
  }

  if (out.length === 0) {
    throw new ShiftPhotoParseError("Nenhum plantão foi identificado na escala enviada.");
  }

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
}
