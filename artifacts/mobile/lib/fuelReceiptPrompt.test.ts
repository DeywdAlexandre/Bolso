import { describe, expect, it } from "vitest";
import { buildFuelReceiptPrompt, FuelReceiptParseError, parseFuelReceiptResponse } from "./fuelReceiptPrompt";

describe("fuelReceiptPrompt", () => {
  it("gera prompt com data e tipo de motor", () => {
    const p = buildFuelReceiptPrompt({ todayStr: "2026-11-28", vehicleFuelType: "flex" });
    expect(p).toContain("2026-11-28");
    expect(p).toContain("flex");
  });

  it("interpreta JSON com crases e calcula preço/L quando ausente", () => {
    const raw = `\`\`\`json
    {"totalCost": 200, "liters": 40, "date": "2026-11-25", "fuelUsed": "etanol", "station": "Posto Ipiranga", "odometer": 52100}
    \`\`\``;
    const res = parseFuelReceiptResponse(raw, "2026-11-28");
    expect(res.totalCost).toBe(200);
    expect(res.liters).toBe(40);
    expect(res.pricePerLiter).toBe(5);
    expect(res.fuelUsed).toBe("etanol");
    expect(res.station).toBe("Posto Ipiranga");
    expect(res.odometer).toBe(52100);
    expect(res.date).toBe("2026-11-25");
  });

  it("falha com FuelReceiptParseError quando não há valores suficientes", () => {
    expect(() => parseFuelReceiptResponse(`{"totalCost": 150}`, "2026-11-28")).toThrow(FuelReceiptParseError);
  });
});
