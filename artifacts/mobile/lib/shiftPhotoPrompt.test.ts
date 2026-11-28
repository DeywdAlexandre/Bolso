import { describe, expect, it } from "vitest";
import { buildShiftPhotoPrompt, parseShiftPhotoResponse, ShiftPhotoParseError } from "./shiftPhotoPrompt";

describe("shiftPhotoPrompt", () => {
  it("monta prompt incluindo filtro por pessoa e mês de referência", () => {
    const prompt = buildShiftPhotoPrompt({ targetYearMonth: "2026-11", personHint: "Deywd" });
    expect(prompt).toContain("2026-11");
    expect(prompt).toContain("Deywd");
  });

  it("extrai e ordena plantões de JSON envolvido em markdown", () => {
    const raw = `\`\`\`json
    {"shifts":[
      {"date":"2026-11-15","name":"Noturno","startTime":"19h","endTime":"7h","type":"extra","value":650,"location":"Hospital A"},
      {"date":"2026-11-05","name":"Diurno","startTime":"07:00","endTime":"19:00","type":"ordinary"}
    ]}
    \`\`\``;
    const items = parseShiftPhotoResponse(raw);
    expect(items).toHaveLength(2);
    expect(items[0]!.date).toBe("2026-11-05");
    expect(items[1]!.startTime).toBe("19:00");
    expect(items[1]!.endTime).toBe("07:00");
    expect(items[1]!.value).toBe(650);
  });

  it("lança erro quando a resposta não contém plantões", () => {
    expect(() => parseShiftPhotoResponse(`{"shifts":[]}`)).toThrow(ShiftPhotoParseError);
  });
});
