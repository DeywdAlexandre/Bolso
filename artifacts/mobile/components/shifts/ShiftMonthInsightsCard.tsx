import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatCurrency } from "@/lib/format";
import { formatHours, type MonthInsights } from "@/lib/shifts";

type Props = {
  insights: MonthInsights;
  monthLabel: string;
};

/** Resumo inteligente do mês: dias trabalhados vs folgas, sequência sem folga, R$/h extra e distribuição por local. */
export function ShiftMonthInsightsCard({ insights, monthLabel }: Props) {
  const colors = useColors();
  const [expanded, setExpanded] = useState(false);

  if (insights.workedDays === 0) return null;

  const heavyStreak = insights.maxConsecutiveDays >= 5;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.header} hitSlop={6}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Feather name="bar-chart-2" size={15} color={colors.primary} />
          <Text style={[styles.title, { color: colors.foreground }]}>
            Resumo de {monthLabel}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {insights.conflictDays.length > 0 && (
            <View style={[styles.warnPill, { backgroundColor: colors.destructive + "20" }]}>
              <Feather name="alert-triangle" size={11} color={colors.destructive} />
              <Text style={{ fontSize: 10, fontFamily: "Inter_700Bold", color: colors.destructive }}>
                {insights.conflictDays.length} {insights.conflictDays.length === 1 ? "conflito" : "conflitos"}
              </Text>
            </View>
          )}
          <Feather
            name={expanded ? "chevron-up" : "chevron-down"}
            size={17}
            color={colors.mutedForeground}
          />
        </View>
      </Pressable>

      {/* Linha sempre visível de indicadores-chave */}
      <View style={styles.metricsRow}>
        <View style={[styles.metricBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Text style={[styles.metricValue, { color: colors.foreground }]}>
            {insights.workedDays}d / {insights.offDays}d
          </Text>
          <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Trab. / Folgas</Text>
        </View>

        <View
          style={[
            styles.metricBox,
            {
              backgroundColor: heavyStreak ? colors.accent + "14" : colors.background,
              borderColor: heavyStreak ? colors.accent + "55" : colors.border,
            },
          ]}
        >
          <Text style={[styles.metricValue, { color: heavyStreak ? colors.accent : colors.foreground }]}>
            {insights.maxConsecutiveDays} {insights.maxConsecutiveDays === 1 ? "dia" : "dias"}
          </Text>
          <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Maior sequência</Text>
        </View>

        <View style={[styles.metricBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Text style={[styles.metricValue, { color: insights.hourlyRateExtra ? colors.income : colors.mutedForeground }]}>
            {insights.hourlyRateExtra ? `${formatCurrency(insights.hourlyRateExtra)}/h` : "—"}
          </Text>
          <Text style={[styles.metricLabel, { color: colors.mutedForeground }]}>Média extra</Text>
        </View>
      </View>

      {/* Detalhamento por local/hospital */}
      {expanded && insights.byLocation.length > 0 && (
        <View style={[styles.locSection, { borderTopColor: colors.border }]}>
          <Text style={[styles.subLabel, { color: colors.mutedForeground }]}>Por local / pagador</Text>
          {insights.byLocation.map((loc) => (
            <View key={loc.location} style={styles.locRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.locName, { color: colors.foreground }]} numberOfLines={1}>
                  {loc.location}
                </Text>
                <Text style={[styles.locMeta, { color: colors.mutedForeground }]}>
                  {loc.count} {loc.count === 1 ? "plantão" : "plantões"} · {formatHours(loc.hours)}
                </Text>
              </View>
              {loc.extraTotal > 0 && (
                <Text style={[styles.locVal, { color: colors.income }]}>
                  {formatCurrency(loc.extraTotal)}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginTop: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 13.5, fontFamily: "Inter_700Bold" },
  warnPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  metricsRow: {
    flexDirection: "row",
    gap: 8,
  },
  metricBox: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 2,
  },
  metricValue: { fontSize: 13.5, fontFamily: "Inter_700Bold" },
  metricLabel: { fontSize: 10.5, fontFamily: "Inter_500Medium", textAlign: "center" },
  locSection: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 8,
  },
  subLabel: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  locRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  locName: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  locMeta: { fontSize: 11, fontFamily: "Inter_400Regular" },
  locVal: { fontSize: 13, fontFamily: "Inter_700Bold" },
});
