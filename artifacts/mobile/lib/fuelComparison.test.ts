import { describe, expect, it } from "vitest";
import { computeFuelSegments } from "./fuelSegments";
import {
  computeEstimatedRange,
  computeFuelBreakdown,
  computeStationRanking,
  evaluateFlexChoice,
} from "./fuelComparison";
import type { Fueling } from "./types";

const mkFueling = (
  id: string,
  odometer: number,
  liters: number,
  pricePerLiter: number,
  extra: Partial<Fueling> = {},
): Fueling => ({
  id,
  vehicleId: "v1",
  date: "2026-10-01T12:00:00.000Z",
  odometer,
  liters,
  pricePerLiter,
  totalCost: Number((liters * pricePerLiter).toFixed(2)),
  tankStatus: "full",
  createdAt: "2026-10-01T12:00:00.000Z",
  ...extra,
});

describe("computeFuelBreakdown", () => {
  it("separa corretamente o desempenho de Gasolina e Etanol em trechos Cheio->Cheio", () => {
    const fuelings: Fueling[] = [
      // Cheio 1 (gasolina): alimenta trecho 1 (10000 -> 10400 = 400km)
      mkFueling("f1", 10000, 40, 6.0, { date: "2026-10-01", fuelUsed: "gasolina" }),
      // Cheio 2 (etanol): fecha trecho 1 com 40L -> 10 km/L; e alimenta trecho 2 (10400 -> 10720 = 320km)
      mkFueling("f2", 10400, 40, 4.0, { date: "2026-10-10", fuelUsed: "etanol" }),
      // Cheio 3 (etanol): fecha trecho 2 com 40L -> 8 km/L
      mkFueling("f3", 10720, 40, 4.0, { date: "2026-10-20", fuelUsed: "etanol" }),
    ];

    const segs = computeFuelSegments(fuelings);
    const breakdown = computeFuelBreakdown(fuelings, segs, "flex");

    expect(breakdown).toHaveLength(2);
    const gas = breakdown.find((b) => b.fuel === "gasolina")!;
    const eth = breakdown.find((b) => b.fuel === "etanol")!;
    expect(gas.avgKmPerLiter).toBeCloseTo(10, 2);
    expect(eth.avgKmPerLiter).toBeCloseTo(8, 2);
  });

  it("ignora trechos com mistura de combustíveis para não distorcer a média", () => {
    const fuelings: Fueling[] = [
      mkFueling("f1", 10000, 40, 6.0, { fuelUsed: "gasolina", tankStatus: "full" }),
      mkFueling("f2", 10200, 20, 4.0, { fuelUsed: "etanol", tankStatus: "partial" }),
      mkFueling("f3", 10500, 30, 6.0, { fuelUsed: "gasolina", tankStatus: "full" }),
    ];
    const segs = computeFuelSegments(fuelings);
    const breakdown = computeFuelBreakdown(fuelings, segs, "flex");
    expect(breakdown).toHaveLength(0);
  });
});

describe("evaluateFlexChoice", () => {
  it("usa a regra dos 70% quando não há dados medidos", () => {
    const res = evaluateFlexChoice({ gasPrice: 6.0, ethanolPrice: 3.9, tankCapacityLiters: 50 })!;
    expect(res.usingMeasuredData).toBe(false);
    expect(res.breakEvenRatio).toBeCloseTo(0.7, 2);
    expect(res.winner).toBe("etanol");
    expect(res.savingsPerTank).toBeGreaterThan(0);
  });

  it("usa a proporção real medida do veículo quando disponível", () => {
    // Carro faz 8 km/L no etanol e 10 km/L na gasolina -> equilíbrio real é 80%!
    // Com etanol a 4,50 e gasolina a 6,00 (75%), na regra dos 70% daria gasolina, mas no carro real dá etanol!
    const res = evaluateFlexChoice({
      gasPrice: 6.0,
      ethanolPrice: 4.5,
      gasKmL: 10,
      ethanolKmL: 8,
      tankCapacityLiters: 50,
    })!;
    expect(res.usingMeasuredData).toBe(true);
    expect(res.breakEvenRatio).toBeCloseTo(0.8, 2);
    expect(res.winner).toBe("etanol");
    expect(res.ethanolCostPerKm).toBeCloseTo(0.5625, 3);
    expect(res.gasCostPerKm).toBeCloseTo(0.6, 3);
  });
});

describe("computeStationRanking & computeEstimatedRange", () => {
  it("agrupa postos sem diferenciar maiúsculas e ordena pelo menor preço médio", () => {
    const fuelings: Fueling[] = [
      mkFueling("f1", 10000, 30, 6.1, { station: "Posto Shell Centro", date: "2026-10-01" }),
      mkFueling("f2", 10300, 30, 5.9, { station: "posto shell centro", date: "2026-10-10" }),
      mkFueling("f3", 10600, 40, 5.75, { station: "Ipiranga Av Brasil", date: "2026-10-15" }),
    ];
    const ranking = computeStationRanking(fuelings);
    expect(ranking).toHaveLength(2);
    expect(ranking[0]!.name).toBe("Ipiranga Av Brasil");
    expect(ranking[0]!.avgPricePerLiter).toBeCloseTo(5.75, 2);
    expect(ranking[1]!.count).toBe(2);
    expect(ranking[1]!.avgPricePerLiter).toBeCloseTo(6.0, 2);
  });

  it("estima a autonomia do tanque cheio corretamente", () => {
    expect(computeEstimatedRange(11.4, 50)).toBe(570);
    expect(computeEstimatedRange(null, 50)).toBeNull();
  });
});
