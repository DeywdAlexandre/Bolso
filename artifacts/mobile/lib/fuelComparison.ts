import type { FuelSegment } from "./fuelSegments";
import { sortFuelings } from "./fuelSegments";
import type { FuelType, FuelUsed, Fueling } from "./types";

export const FUEL_USED_LABELS: Record<FuelUsed, string> = {
  gasolina: "Gasolina",
  gasolina_aditivada: "Gas. Aditivada",
  etanol: "Etanol",
  diesel: "Diesel",
  gnv: "GNV",
};

export const FUEL_USED_SHORT: Record<FuelUsed, string> = {
  gasolina: "Gasolina",
  gasolina_aditivada: "Aditivada",
  etanol: "Etanol",
  diesel: "Diesel",
  gnv: "GNV",
};

/** Opções de combustível sugeridas no formulário de abastecimento conforme o motor do veículo. */
export function fuelOptionsForVehicle(fuelType: FuelType): FuelUsed[] {
  switch (fuelType) {
    case "flex":
      return ["gasolina", "etanol", "gasolina_aditivada"];
    case "gasolina":
      return ["gasolina", "gasolina_aditivada"];
    case "etanol":
      return ["etanol"];
    case "diesel":
      return ["diesel"];
    case "gnv":
      return ["gnv", "gasolina", "etanol"];
    default:
      return ["gasolina", "etanol", "gasolina_aditivada", "diesel", "gnv"];
  }
}

/** Combustível padrão para o veículo quando o abastecimento não especificou `fuelUsed`. */
export function defaultFuelUsed(fuelType: FuelType): FuelUsed {
  if (fuelType === "etanol") return "etanol";
  if (fuelType === "diesel") return "diesel";
  if (fuelType === "gnv") return "gnv";
  return "gasolina";
}

/** Agrupa gasolina comum e aditivada sob "gasolina" para a comparação Flex. */
export function fuelComparisonGroup(fuel: FuelUsed): "gasolina" | "etanol" | "diesel" | "gnv" {
  return fuel === "gasolina_aditivada" ? "gasolina" : fuel;
}

export type FuelPerformance = {
  fuel: "gasolina" | "etanol" | "diesel" | "gnv";
  label: string;
  segmentsCount: number;
  totalKm: number;
  totalLiters: number;
  totalCost: number;
  avgKmPerLiter: number;
  avgCostPerKm: number;
  avgPricePerLiter: number;
  bestKmPerLiter: number;
  worstKmPerLiter: number;
  lastPricePerLiter: number | null;
};

/**
 * Calcula desempenho real por combustível a partir dos trechos medidos.
 *
 * Para `Cheio → Cheio`, o combustível efetivamente queimado no trecho foi o colocado no abastecimento
 * inicial (`startId`) e nos parciais intermediários (exceto o cheio final, que entra para o próximo trecho).
 * Para `Reserva → Reserva`, foi o colocado do `litersFrom` até `litersTo`.
 * Se todos os abastecimentos que alimentaram o trecho pertencem ao mesmo grupo de combustível, o trecho
 * é contabilizado naquele combustível; trechos mistos são ignorados para não distorcer a média.
 */
export function computeFuelBreakdown(
  allFuelings: Fueling[],
  segments: FuelSegment[],
  vehicleFuelType: FuelType,
): FuelPerformance[] {
  const sorted = sortFuelings(allFuelings);
  const byIdIndex = new Map<string, number>();
  sorted.forEach((f, idx) => byIdIndex.set(f.id, idx));

  const inferGroup = (f: Fueling): "gasolina" | "etanol" | "diesel" | "gnv" | null => {
    if (f.fuelUsed) return fuelComparisonGroup(f.fuelUsed);
    if (vehicleFuelType !== "flex") return fuelComparisonGroup(defaultFuelUsed(vehicleFuelType));
    return null;
  };

  type Acc = {
    segmentsCount: number;
    totalKm: number;
    totalLiters: number;
    totalCost: number;
    best: number;
    worst: number;
  };
  const accMap = new Map<"gasolina" | "etanol" | "diesel" | "gnv", Acc>();

  for (const seg of segments) {
    const startIdx = byIdIndex.get(seg.startId);
    const endIdx = byIdIndex.get(seg.endId);
    if (startIdx == null || endIdx == null) continue;

    // Quais abastecimentos forneceram o combustível efetivamente queimado nesse trecho:
    // - Cheio→Cheio: do Cheio inicial até o último parcial antes do Cheio final (startIdx .. endIdx - 1)
    // - Reserva→Reserva: de startIdx até endIdx - 1 (mesmo intervalo litersFrom .. litersTo)
    const burnedFrom = startIdx;
    const burnedTo = endIdx - 1;
    const groups = new Set<"gasolina" | "etanol" | "diesel" | "gnv">();
    let unknown = false;

    for (let i = burnedFrom; i <= burnedTo; i++) {
      const f = sorted[i];
      if (!f) continue;
      const g = inferGroup(f);
      if (!g) {
        unknown = true;
        break;
      }
      groups.add(g);
    }

    if (unknown || groups.size !== 1) continue;
    const group = [...groups][0]!;
    const prev = accMap.get(group) ?? {
      segmentsCount: 0,
      totalKm: 0,
      totalLiters: 0,
      totalCost: 0,
      best: 0,
      worst: Infinity,
    };
    prev.segmentsCount += 1;
    prev.totalKm += seg.km;
    prev.totalLiters += seg.liters;
    prev.totalCost += seg.cost;
    prev.best = Math.max(prev.best, seg.kmPerLiter);
    prev.worst = Math.min(prev.worst, seg.kmPerLiter);
    accMap.set(group, prev);
  }

  // Último preço pago por grupo de combustível (mesmo sem trecho fechado)
  const lastPriceByGroup = new Map<"gasolina" | "etanol" | "diesel" | "gnv", number>();
  const byDateDesc = [...sorted].sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer);
  for (const f of byDateDesc) {
    const g = inferGroup(f);
    if (g && !lastPriceByGroup.has(g) && f.pricePerLiter > 0) {
      lastPriceByGroup.set(g, f.pricePerLiter);
    }
  }

  const labels: Record<"gasolina" | "etanol" | "diesel" | "gnv", string> = {
    gasolina: "Gasolina",
    etanol: "Etanol",
    diesel: "Diesel",
    gnv: "GNV",
  };

  const out: FuelPerformance[] = [];
  for (const [fuel, acc] of accMap.entries()) {
    if (acc.totalLiters <= 0 || acc.totalKm <= 0) continue;
    out.push({
      fuel,
      label: labels[fuel],
      segmentsCount: acc.segmentsCount,
      totalKm: acc.totalKm,
      totalLiters: acc.totalLiters,
      totalCost: acc.totalCost,
      avgKmPerLiter: acc.totalKm / acc.totalLiters,
      avgCostPerKm: acc.totalCost / acc.totalKm,
      avgPricePerLiter: acc.totalCost / acc.totalLiters,
      bestKmPerLiter: acc.best,
      worstKmPerLiter: acc.worst,
      lastPricePerLiter: lastPriceByGroup.get(fuel) ?? null,
    });
  }

  return out.sort((a, b) => a.avgCostPerKm - b.avgCostPerKm);
}

export type FlexEvaluation = {
  winner: "etanol" | "gasolina" | "empate";
  /** Preço Etanol / Preço Gasolina (ex.: 0.68 = 68%). */
  priceRatio: number;
  /** Limite de equilíbrio real do carro (ethanolKmL / gasKmL) ou 0.70 padrão. */
  breakEvenRatio: number;
  usingMeasuredData: boolean;
  gasCostPerKm: number | null;
  ethanolCostPerKm: number | null;
  savingsPercent: number;
  /** Economia estimada por tanque cheio (quando `tankCapacityLiters` é informado). */
  savingsPerTank: number | null;
};

/** Avalia se Gasolina ou Etanol compensa mais no posto, usando a eficiência real do carro quando disponível. */
export function evaluateFlexChoice(params: {
  gasPrice: number;
  ethanolPrice: number;
  gasKmL?: number | null;
  ethanolKmL?: number | null;
  tankCapacityLiters?: number;
}): FlexEvaluation | null {
  const { gasPrice, ethanolPrice, gasKmL, ethanolKmL, tankCapacityLiters } = params;
  if (gasPrice <= 0 || ethanolPrice <= 0) return null;

  const usingMeasuredData = !!(gasKmL && gasKmL > 0 && ethanolKmL && ethanolKmL > 0);
  const breakEvenRatio = usingMeasuredData ? ethanolKmL! / gasKmL! : 0.7;
  const priceRatio = ethanolPrice / gasPrice;

  const gasCostPerKm = usingMeasuredData ? gasPrice / gasKmL! : null;
  const ethanolCostPerKm = usingMeasuredData ? ethanolPrice / ethanolKmL! : null;

  const diff = priceRatio - breakEvenRatio;
  let winner: FlexEvaluation["winner"] = "empate";
  if (diff < -0.005) winner = "etanol";
  else if (diff > 0.005) winner = "gasolina";

  // Percentual de economia do vencedor em relação ao outro combustível para rodar a mesma distância
  const savingsPercent =
    winner === "etanol"
      ? (1 - priceRatio / breakEvenRatio) * 100
      : winner === "gasolina"
        ? (1 - breakEvenRatio / priceRatio) * 100
        : 0;

  let savingsPerTank: number | null = null;
  if (tankCapacityLiters && tankCapacityLiters > 0 && winner !== "empate") {
    // Baseado no custo de rodar a autonomia de 1 tanque do combustível vencedor
    const winnerTankCost = (winner === "etanol" ? ethanolPrice : gasPrice) * tankCapacityLiters;
    const loserEquivalentCost =
      winner === "etanol"
        ? winnerTankCost * (breakEvenRatio / priceRatio)
        : winnerTankCost * (priceRatio / breakEvenRatio);
    savingsPerTank = Math.max(0, loserEquivalentCost - winnerTankCost);
  }

  return {
    winner,
    priceRatio,
    breakEvenRatio,
    usingMeasuredData,
    gasCostPerKm,
    ethanolCostPerKm,
    savingsPercent,
    savingsPerTank,
  };
}

export type StationStat = {
  name: string;
  count: number;
  avgPricePerLiter: number;
  lastPricePerLiter: number;
  lastDate: string;
  totalSpent: number;
};

/** Ranking de postos ordenados pelo menor preço médio por litro. */
export function computeStationRanking(fuelings: Fueling[]): StationStat[] {
  const map = new Map<
    string,
    {
      displayName: string;
      count: number;
      totalLiters: number;
      totalSpent: number;
      lastDate: string;
      lastPrice: number;
    }
  >();

  for (const f of fuelings) {
    const raw = f.station?.trim();
    if (!raw || f.liters <= 0 || f.pricePerLiter <= 0) continue;
    const key = raw.toLowerCase();
    const cur = map.get(key);
    if (!cur) {
      map.set(key, {
        displayName: raw,
        count: 1,
        totalLiters: f.liters,
        totalSpent: f.totalCost,
        lastDate: f.date,
        lastPrice: f.pricePerLiter,
      });
    } else {
      cur.count += 1;
      cur.totalLiters += f.liters;
      cur.totalSpent += f.totalCost;
      if (f.date >= cur.lastDate) {
        cur.lastDate = f.date;
        cur.lastPrice = f.pricePerLiter;
        cur.displayName = raw;
      }
    }
  }

  return [...map.values()]
    .map((s) => ({
      name: s.displayName,
      count: s.count,
      avgPricePerLiter: s.totalSpent / s.totalLiters,
      lastPricePerLiter: s.lastPrice,
      lastDate: s.lastDate,
      totalSpent: s.totalSpent,
    }))
    .sort((a, b) => a.avgPricePerLiter - b.avgPricePerLiter);
}

/** Autonomia estimada de um tanque cheio em km. */
export function computeEstimatedRange(
  avgKmPerLiter: number | null,
  tankCapacityLiters?: number,
): number | null {
  if (!avgKmPerLiter || avgKmPerLiter <= 0 || !tankCapacityLiters || tankCapacityLiters <= 0) {
    return null;
  }
  return Math.round(avgKmPerLiter * tankCapacityLiters);
}
