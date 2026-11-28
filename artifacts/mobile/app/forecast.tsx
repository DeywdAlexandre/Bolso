import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Stack } from "expo-router";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { computeCashflowForecast, type ForecastEventKind } from "@/lib/cashflowForecast";
import { formatCurrency, formatCurrencyCompact, formatDate, toIsoDay } from "@/lib/format";

const KIND_META: Record<ForecastEventKind, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  card: { label: "Cartão", icon: "credit-card" },
  recurring: { label: "Fixo", icon: "repeat" },
  shift: { label: "Plantão", icon: "calendar" },
  loan: { label: "Empréstimo", icon: "users" },
};

export default function ForecastScreen() {
  const colors = useColors();
  const { balances, accounts, transactions, transfers, cardImports, recurring, shifts, loans, loanPayments } =
    useAppData();
  const [selectedDays, setSelectedDays] = useState<30 | 60 | 90>(30);
  const todayStr = toIsoDay(new Date());

  const forecast = useMemo(
    () =>
      computeCashflowForecast({
        currentBalance: balances.total,
        accounts,
        transactions,
        transfers,
        cardImports,
        recurring,
        shifts,
        loans,
        loanPayments,
        todayStr,
      }),
    [balances.total, accounts, transactions, transfers, cardImports, recurring, shifts, loans, loanPayments, todayStr],
  );

  const activeHorizon = forecast.horizons.find((h) => h.days === selectedDays) ?? forecast.horizons[0]!;
  const visibleEvents = useMemo(
    () => forecast.events.filter((e) => e.date <= activeHorizon.endDate),
    [forecast.events, activeHorizon.endDate],
  );

  // Pontos para o gráfico de linha SVG
  const chartData = useMemo(() => {
    const pts = [
      { date: forecast.today, balance: forecast.currentBalance },
      ...visibleEvents.map((e) => ({ date: e.date, balance: e.runningBalance })),
    ];
    const values = pts.map((p) => p.balance);
    const minVal = Math.min(...values, 0);
    const maxVal = Math.max(...values, 1);
    const span = maxVal - minVal || 1;
    const width = 320;
    const height = 110;
    const padX = 10;
    const padY = 12;

    const coords = pts.map((p, idx) => {
      const x = pts.length === 1 ? width / 2 : padX + (idx / (pts.length - 1)) * (width - padX * 2);
      const y = padY + (1 - (p.balance - minVal) / span) * (height - padY * 2);
      return { x, y, balance: p.balance };
    });
    const zeroY = padY + (1 - (0 - minVal) / span) * (height - padY * 2);
    return {
      width,
      height,
      zeroY,
      hasNegative: minVal < 0,
      polyline: coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" "),
      last: coords[coords.length - 1]!,
    };
  }, [forecast.today, forecast.currentBalance, visibleEvents]);

  return (
    <>
      <Stack.Screen options={{ title: "Saldo Futuro Projetado" }} />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heroLabel, { color: colors.mutedForeground }]}>Saldo atual</Text>
              <Text style={[styles.heroValue, { color: colors.foreground }]}>
                {formatCurrency(forecast.currentBalance)}
              </Text>
            </View>
            <Feather name="arrow-right" size={20} color={colors.mutedForeground} />
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={[styles.heroLabel, { color: colors.mutedForeground }]}>Em {selectedDays} dias</Text>
              <Text
                style={[
                  styles.heroValue,
                  { color: activeHorizon.projectedBalance < 0 ? colors.destructive : colors.income },
                ]}
              >
                {formatCurrency(activeHorizon.projectedBalance)}
              </Text>
            </View>
          </View>

          <View style={styles.inOutRow}>
            <View style={[styles.inOutPill, { backgroundColor: colors.income + "15" }]}>
              <Feather name="arrow-up-right" size={14} color={colors.income} />
              <Text style={[styles.inOutText, { color: colors.income }]}>
                +{formatCurrency(activeHorizon.totalInflow)}
              </Text>
            </View>
            <View style={[styles.inOutPill, { backgroundColor: colors.destructive + "15" }]}>
              <Feather name="arrow-down-left" size={14} color={colors.destructive} />
              <Text style={[styles.inOutText, { color: colors.destructive }]}>
                -{formatCurrency(activeHorizon.totalOutflow)}
              </Text>
            </View>
          </View>

          {forecast.lowestPoint.balance < 0 && (
            <View style={[styles.alertBox, { backgroundColor: colors.destructive + "15", borderColor: colors.destructive + "50" }]}>
              <Feather name="alert-triangle" size={16} color={colors.destructive} />
              <Text style={[styles.alertText, { color: colors.destructive }]}>
                Atenção: seu saldo pode ficar negativo ({formatCurrency(forecast.lowestPoint.balance)}) em{" "}
                {formatDate(forecast.lowestPoint.date)}.
              </Text>
            </View>
          )}
        </View>

        {/* Seletor 30 / 60 / 90 dias */}
        <View style={styles.horizonRow}>
          {forecast.horizons.map((h) => {
            const active = h.days === selectedDays;
            const negative = h.projectedBalance < 0;
            return (
              <Pressable
                key={h.days}
                onPress={() => setSelectedDays(h.days)}
                style={[
                  styles.horizonCard,
                  {
                    backgroundColor: active ? colors.primary + "15" : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[styles.horizonDays, { color: active ? colors.primary : colors.mutedForeground }]}>
                  {h.days} dias
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    styles.horizonBal,
                    { color: negative ? colors.destructive : colors.foreground },
                  ]}
                >
                  {formatCurrencyCompact(h.projectedBalance)}
                </Text>
                <Text style={[styles.horizonCount, { color: colors.mutedForeground }]}>
                  {h.eventsCount} {h.eventsCount === 1 ? "evento" : "eventos"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Gráfico de tendência */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Curva de saldo ({selectedDays} dias)
          </Text>
          <View style={{ alignItems: "center", paddingVertical: 4 }}>
            <Svg width="100%" height={chartData.height} viewBox={`0 0 ${chartData.width} ${chartData.height}`}>
              {chartData.hasNegative && (
                <Line
                  x1={0}
                  y1={chartData.zeroY}
                  x2={chartData.width}
                  y2={chartData.zeroY}
                  stroke={colors.destructive}
                  strokeDasharray="4,4"
                  strokeWidth={1}
                  opacity={0.6}
                />
              )}
              <Polyline
                points={chartData.polyline}
                fill="none"
                stroke={activeHorizon.projectedBalance < 0 ? colors.destructive : colors.primary}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle
                cx={chartData.last.x}
                cy={chartData.last.y}
                r={4.5}
                fill={activeHorizon.projectedBalance < 0 ? colors.destructive : colors.primary}
              />
            </Svg>
          </View>
          <Text style={[styles.chartHint, { color: colors.mutedForeground }]}>
            Considera faturas parceladas, despesas/receitas fixas, plantões extras a receber e parcelas de empréstimos.
          </Text>
        </View>

        {/* Linha do tempo */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Eventos previstos ({visibleEvents.length})
          </Text>
          {visibleEvents.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              Nenhum evento futuro encontrado nos próximos {selectedDays} dias. Cadastre fixos, parcelas ou plantões para alimentar a projeção.
            </Text>
          ) : (
            visibleEvents.map((ev, idx) => {
              const meta = KIND_META[ev.kind];
              const isInflow = ev.amount >= 0;
              return (
                <View key={ev.id}>
                  <View style={styles.eventRow}>
                    <View
                      style={[
                        styles.eventIcon,
                        { backgroundColor: (isInflow ? colors.income : colors.destructive) + "15" },
                      ]}
                    >
                      <Feather name={meta.icon} size={15} color={isInflow ? colors.income : colors.destructive} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.eventTitle, { color: colors.foreground }]} numberOfLines={1}>
                        {ev.title}
                      </Text>
                      <Text style={[styles.eventMeta, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {formatDate(ev.date)} · {meta.label}
                        {ev.subtitle ? ` · ${ev.subtitle}` : ""}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 2 }}>
                      <Text style={[styles.eventAmount, { color: isInflow ? colors.income : colors.destructive }]}>
                        {isInflow ? "+" : "-"}
                        {formatCurrency(Math.abs(ev.amount))}
                      </Text>
                      <Text
                        style={[
                          styles.runningBal,
                          { color: ev.runningBalance < 0 ? colors.destructive : colors.mutedForeground },
                        ]}
                      >
                        Saldo {formatCurrency(ev.runningBalance)}
                      </Text>
                    </View>
                  </View>
                  {idx < visibleEvents.length - 1 && (
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 60 },
  heroCard: { padding: 18, borderRadius: 20, borderWidth: 1, gap: 14 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  heroValue: { fontSize: 20, fontFamily: "Inter_700Bold", marginTop: 2 },
  inOutRow: { flexDirection: "row", gap: 10 },
  inOutPill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, borderRadius: 12 },
  inOutText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  alertBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  alertText: { flex: 1, fontSize: 12, fontFamily: "Inter_600SemiBold", lineHeight: 17 },
  horizonRow: { flexDirection: "row", gap: 10 },
  horizonCard: { flex: 1, padding: 12, borderRadius: 16, borderWidth: 1.5, alignItems: "center", gap: 4 },
  horizonDays: { fontSize: 11, fontFamily: "Inter_700Bold", textTransform: "uppercase" },
  horizonBal: { fontSize: 16, fontFamily: "Inter_700Bold" },
  horizonCount: { fontSize: 11, fontFamily: "Inter_500Medium" },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 12 },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_700Bold" },
  chartHint: { fontSize: 11, fontFamily: "Inter_400Regular", lineHeight: 16 },
  emptyText: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  eventRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  eventIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  eventTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  eventMeta: { fontSize: 11, fontFamily: "Inter_500Medium" },
  eventAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  runningBal: { fontSize: 11, fontFamily: "Inter_500Medium" },
  divider: { height: 1 },
});
