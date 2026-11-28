import { describe, expect, it } from "vitest";
import { buildMonthScheduleIcs, formatMonthScheduleText } from "./shiftExport";
import type { Shift } from "./types";

const s = (overrides: Partial<Shift>): Shift => ({
  id: "s1",
  name: "Plantão Diurno",
  type: "ordinary",
  date: "2026-11-10",
  startTime: "07:00",
  endTime: "19:00",
  createdAt: "x",
  ...overrides,
});

describe("shiftExport", () => {
  it("formata resumo do mês em texto pronto para WhatsApp", () => {
    const text = formatMonthScheduleText(
      [
        s({ id: "1", date: "2026-11-10", location: "Santa Casa" }),
        s({ id: "2", date: "2026-11-12", name: "Extra Noturno", type: "extra", value: 600, startTime: "19:00", endTime: "07:00" }),
      ],
      2026,
      10,
    );
    expect(text).toContain("Escala de Novembro / 2026");
    expect(text).toContain("2 plantões · 24h");
    expect(text).toContain("Santa Casa");
    expect(text).toContain("[Extra]");
  });

  it("gera arquivo .ics válido tratando plantão noturno que vira o dia", () => {
    const ics = buildMonthScheduleIcs(
      [s({ id: "n1", date: "2026-11-30", name: "Noturno", startTime: "19:00", endTime: "07:00", location: "UPA" })],
      2026,
      10,
    );
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART:20261130T190000");
    expect(ics).toContain("DTEND:20261201T070000");
    expect(ics).toContain("LOCATION:UPA");
    expect(ics).toContain("END:VCALENDAR");
  });
});
