import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatCurrency, parseDecimalPtBr } from "@/lib/format";
import {
  computeFuelBreakdown,
  computeStationRanking,
  evaluateFlexChoice,
} from "@/lib/fuelComparison";
import type { FuelSegment } from "@/lib/fuelSegments";
import type { Fueling, Vehicle } from "@/lib/types";
import { formatKmPerLiter } from "@/lib/vehicleStats";

type Props = {
  vehicle: Vehicle;
  fuelings: Fueling[];
  segments: FuelSegment[];
};

/** Comparativo real de combustíveis (Gasolina × Etanol), calculadora no posto e ranking de postos. */
export function FlexComparisonCard({ vehicle, fuelings, segments }: Props) {
  const colors = useColors();
  const breakdown = useMemo(
    () => computeFuelBreakdown(fuelings, segments, vehicle.fuelType),
    [fuelings, segments, vehicle.fuelType],
  );
  const stations = useMemo(() => computeStationRanking(fuelings), [fuelings]);

  const gasStats = breakdown.find((b) => b.fuel === "gasolina");
  const ethStats = breakdown.find((b) => b.fuel === "etanol");

  const [calcOpen, setCalcOpen] = useState(vehicle.fuelType === "flex");
  const [gasPriceStr, setGasPriceStr] = useState(() =>
    gasStats?.lastPricePerLiter ? gasStats.lastPricePerLiter.toFixed(2).replace(".", ",") : "",
  );
  const [ethPriceStr, setEthPriceStr] = useState(() =>
    ethStats?.lastPricePerLiter ? ethStats.lastPricePerLiter.toFixed(2).replace(".", ",") : "",
  );

  const evaluation = useMemo(() => {
    const gasPrice = parseDecimalPtBr(gasPriceStr);
    const ethanolPrice = parseDecimalPtBr(ethPriceStr);
    return evaluateFlexChoice({
      gasPrice,
      ethanolPrice,
      gasKmL: gasStats?.avgKmPerLiter,
      ethanolKmL: ethStats?.avgKmPerLiter,
      tankCapacityLiters: vehicle.tankCapacityLiters,
    });
  }, [gasPriceStr, ethPriceStr, gasStats, ethStats, vehicle.tankCapacityLiters]);

  const isFlex = vehicle.fuelType === "flex";
  if (!isFlex && breakdown.length <= 1 && stations.length === 0) return null;

  return (
    <View style={{ gap: 12 }}>
      {/* Desempenho real por combustível */}
      {breakdown.length > 0 && (isFlex || breakdown.length > 1) && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Desempenho por combustível
            </Text>
            {gasStats && ethStats && (
              <View style={[styles.pill, { backgroundColor: colors.primary + "1F" }]}>
                <Text style={[styles.pillText, { color: colors.primary }]}>
                  Etanol = {Math.round((ethStats.avgKmPerLiter / gasStats.avgKmPerLiter) * 100)}% da Gasolina
                </Text>
              </View>
            )}
          </View>

          <View style={styles.fuelGrid}>
            {breakdown.map((item, idx) => {
              const isBest = breakdown.length > 1 && idx === 0;
              return (
                <View
                  key={item.fuel}
                  style={[
                    styles.fuelBox,
                    {
                      backgroundColor: colors.background,
                      borderColor: isBest ? colors.income : colors.border,
                    },
                  ]}
                >
                  <View style={styles.fuelBoxHead}>
                    <Text style={[styles.fuelName, { color: colors.foreground }]}>{item.label}</Text>
                    {isBest && (
                      <View style={[styles.bestBadge, { backgroundColor: colors.income + "22" }]}>
                        <Text style={[styles.bestText, { color: colors.income }]}>Mais econômico</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.fuelMain, { color: isBest ? colors.income : colors.foreground }]}>
                    {formatCurrency(item.avgCostPerKm)}/km
                  </Text>
                  <Text style={[styles.fuelMeta, { color: colors.mutedForeground }]}>
                    {formatKmPerLiter(item.avgKmPerLiter)} km/L · média {formatCurrency(item.avgPricePerLiter)}/L
                  </Text>
                  <Text style={[styles.fuelSub, { color: colors.mutedForeground }]}>
                    {item.segmentsCount} {item.segmentsCount === 1 ? "trecho" : "trechos"} · melhor{" "}
                    {formatKmPerLiter(item.bestKmPerLiter)} km/L
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* Calculadora Flex no Posto */}
      {isFlex && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            onPress={() => setCalcOpen((v) => !v)}
            style={styles.headerRow}
            hitSlop={6}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Feather name="sliders" size={16} color={colors.primary} />
              <Text style={[styles.title, { color: colors.foreground }]}>
                Qual compensa no posto?
              </Text>
            </View>
            <Feather
              name={calcOpen ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.mutedForeground}
            />
          </Pressable>

          {calcOpen && (
            <>
              <Text style={[styles.hint, { color: colors.mutedForeground }]}>
                {gasStats && ethStats
                  ? `Usando a eficiência real do seu carro (${Math.round((ethStats.avgKmPerLiter / gasStats.avgKmPerLiter) * 100)}%).`
                  : "Usando a referência padrão de 70%. Registre abastecimentos de ambos para usar a média real do seu carro."}
              </Text>

              <View style={styles.calcRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Gasolina (R$/L)</Text>
                  <TextInput
                    value={gasPriceStr}
                    onChangeText={setGasPriceStr}
                    keyboardType="decimal-pad"
                    placeholder="5,99"
                    placeholderTextColor={colors.mutedForeground}
                    style={[
                      styles.input,
                      { backgroundColor: colors.background, color: colors.foreground, borderColor: colors.border },
                    ]}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Etanol (R$/L)</Text>
                  <TextInput
                    value={ethPriceStr}
                    onChangeText={setEthPriceStr}
                    keyboardType="decimal-pad"
                    placeholder="3,99"
                    placeholderTextColor={colors.mutedForeground}
                    style={[
                      styles.input,
                      { backgroundColor: colors.background, color: colors.foreground, borderColor: colors.border },
                    ]}
                  />
                </View>
              </View>

              {evaluation && (
                <View
                  style={[
                    styles.verdictBox,
                    {
                      backgroundColor:
                        evaluation.winner === "empate" ? colors.muted : colors.income + "1A",
                      borderColor:
                        evaluation.winner === "empate" ? colors.border : colors.income + "55",
                    },
                  ]}
                >
                  <View style={styles.verdictHead}>
                    <Feather
                      name={evaluation.winner === "empate" ? "minus-circle" : "check-circle"}
                      size={16}
                      color={evaluation.winner === "empate" ? colors.mutedForeground : colors.income}
                    />
                    <Text
                      style={[
                        styles.verdictTitle,
                        { color: evaluation.winner === "empate" ? colors.foreground : colors.income },
                      ]}
                    >
                      {evaluation.winner === "empate"
                        ? "Praticamente empate técnico"
                        : evaluation.winner === "etanol"
                          ? "Abasteça com Etanol"
                          : "Abasteça com Gasolina"}
                    </Text>
                  </View>
                  <Text style={[styles.verdictDesc, { color: colors.foreground }]}>
                    Relação atual: {Math.round(evaluation.priceRatio * 100)}% (limite do carro:{" "}
                    {Math.round(evaluation.breakEvenRatio * 100)}%).
                    {evaluation.winner !== "empate"
                      ? ` Economia de ${evaluation.savingsPercent.toFixed(1)}% por km`
                      : ""}
                    {evaluation.savingsPerTank != null && evaluation.savingsPerTank >= 1
                      ? ` (~${formatCurrency(evaluation.savingsPerTank)} por tanque).`
                      : "."}
                  </Text>
                  {evaluation.gasCostPerKm != null && evaluation.ethanolCostPerKm != null && (
                    <Text style={[styles.verdictSub, { color: colors.mutedForeground }]}>
                      Custo estimado: Gasolina {formatCurrency(evaluation.gasCostPerKm)}/km · Etanol{" "}
                      {formatCurrency(evaluation.ethanolCostPerKm)}/km
                    </Text>
                  )}
                </View>
              )}
            </>
          )}
        </View>
      )}

      {/* Ranking de Postos */}
      {stations.length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Postos mais econômicos</Text>
          {stations.slice(0, 5).map((st, i) => (
            <View
              key={st.name}
              style={[
                styles.stationRow,
                i > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
              ]}
            >
              <View style={[styles.rankDot, { backgroundColor: i === 0 ? colors.income + "22" : colors.muted }]}>
                <Text
                  style={{
                    fontSize: 11,
                    fontFamily: "Inter_700Bold",
                    color: i === 0 ? colors.income : colors.mutedForeground,
                  }}
                >
                  #{i + 1}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stationName, { color: colors.foreground }]} numberOfLines={1}>
                  {st.name}
                </Text>
                <Text style={[styles.stationMeta, { color: colors.mutedForeground }]}>
                  {st.count} {st.count === 1 ? "abastecimento" : "abastecimentos"} · último{" "}
                  {formatCurrency(st.lastPricePerLiter)}/L
                </Text>
              </View>
              <Text style={[styles.stationAvg, { color: i === 0 ? colors.income : colors.foreground }]}>
                {formatCurrency(st.avgPricePerLiter)}/L
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 12 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 14, fontFamily: "Inter_700Bold" },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  pillText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  fuelGrid: { gap: 10 },
  fuelBox: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  fuelBoxHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fuelName: { fontSize: 13, fontFamily: "Inter_700Bold" },
  bestBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  bestText: { fontSize: 10, fontFamily: "Inter_700Bold" },
  fuelMain: { fontSize: 20, fontFamily: "Inter_700Bold" },
  fuelMeta: { fontSize: 12, fontFamily: "Inter_500Medium" },
  fuelSub: { fontSize: 11, fontFamily: "Inter_400Regular" },
  hint: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
  calcRow: { flexDirection: "row", gap: 10 },
  inputLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  verdictBox: { padding: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  verdictHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  verdictTitle: { fontSize: 14, fontFamily: "Inter_700Bold" },
  verdictDesc: { fontSize: 12, fontFamily: "Inter_500Medium", lineHeight: 18 },
  verdictSub: { fontSize: 11, fontFamily: "Inter_400Regular" },
  stationRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  rankDot: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  stationName: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  stationMeta: { fontSize: 11, fontFamily: "Inter_400Regular" },
  stationAvg: { fontSize: 14, fontFamily: "Inter_700Bold" },
});
