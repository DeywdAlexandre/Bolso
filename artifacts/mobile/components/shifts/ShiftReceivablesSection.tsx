import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, toIsoDay } from "@/lib/format";
import { summarizeUnpaidShifts } from "@/lib/shiftSwaps";
import type { Shift } from "@/lib/types";

type Props = {
  shifts: Shift[];
  onReceive: (shift: Shift) => void;
};

export function ShiftReceivablesSection({ shifts, onReceive }: Props) {
  const colors = useColors();
  const [payerFilter, setPayerFilter] = useState<string>("all");
  const todayStr = toIsoDay(new Date());

  const summary = useMemo(() => summarizeUnpaidShifts(shifts, todayStr, 30), [shifts, todayStr]);

  const filteredItems = useMemo(() => {
    if (payerFilter === "all") return summary.items;
    return summary.items.filter((i) => i.payer === payerFilter);
  }, [summary.items, payerFilter]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>A receber (realizados)</Text>
          <Text style={[styles.summaryValue, { color: colors.foreground }]}>
            {formatCurrency(summary.totalPending)}
          </Text>
          <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
            {summary.items.length} {summary.items.length === 1 ? "plantão" : "plantões"}
          </Text>
        </View>

        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: summary.overdueCount > 0 ? colors.destructive + "12" : colors.card,
              borderColor: summary.overdueCount > 0 ? colors.destructive + "50" : colors.border,
            },
          ]}
        >
          <Text style={[styles.summaryLabel, { color: summary.overdueCount > 0 ? colors.destructive : colors.mutedForeground }]}>
            Em atraso (+30d)
          </Text>
          <Text style={[styles.summaryValue, { color: summary.overdueCount > 0 ? colors.destructive : colors.income }]}>
            {formatCurrency(summary.overdueTotal)}
          </Text>
          <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
            {summary.overdueCount === 0
              ? "Tudo em dia"
              : `${summary.overdueCount} ${summary.overdueCount === 1 ? "atrasado" : "atrasados"}`}
          </Text>
        </View>
      </View>

      {summary.byPayer.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Pressable
            onPress={() => setPayerFilter("all")}
            style={[
              styles.chip,
              {
                backgroundColor: payerFilter === "all" ? colors.primary : colors.card,
                borderColor: payerFilter === "all" ? colors.primary : colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: payerFilter === "all" ? colors.primaryForeground : colors.foreground },
              ]}
            >
              Todos ({summary.items.length})
            </Text>
          </Pressable>
          {summary.byPayer.map((p) => {
            const active = payerFilter === p.payer;
            return (
              <Pressable
                key={p.payer}
                onPress={() => setPayerFilter(p.payer)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? colors.primaryForeground : colors.foreground }]}>
                  {p.payer} · {formatCurrency(p.total)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {filteredItems.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="check-circle" size={32} color={colors.income} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Nenhum plantão pendente</Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            Todos os seus plantões extras já realizados foram recebidos.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {filteredItems.map(({ shift, payer, amount, daysSince, isOverdue }) => (
            <View
              key={shift.id}
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: isOverdue ? colors.destructive + "60" : colors.border,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.itemTitle, { color: colors.foreground }]} numberOfLines={1}>
                    {shift.name}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: isOverdue ? colors.destructive + "20" : colors.muted },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: isOverdue ? colors.destructive : colors.mutedForeground },
                      ]}
                    >
                      {isOverdue ? `Atrasado · ${daysSince}d` : `Há ${daysSince}d`}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.meta, { color: colors.mutedForeground }]}>
                  {payer} · {formatDate(shift.date)} · {shift.startTime}–{shift.endTime}
                </Text>
                <Text style={[styles.amount, { color: colors.income }]}>{formatCurrency(amount)}</Text>
              </View>

              <Pressable
                onPress={() => onReceive(shift)}
                style={({ pressed }) => [
                  styles.receiveBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Feather name="dollar-sign" size={14} color={colors.primaryForeground} />
                <Text style={[styles.receiveText, { color: colors.primaryForeground }]}>Receber</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingHorizontal: 20, gap: 14, marginTop: 12 },
  summaryRow: { flexDirection: "row", gap: 12 },
  summaryCard: { flex: 1, padding: 14, borderRadius: 18, borderWidth: 1, gap: 4 },
  summaryLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  summaryValue: { fontSize: 18, fontFamily: "Inter_700Bold" },
  summaryHint: { fontSize: 12, fontFamily: "Inter_500Medium" },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  emptyCard: { padding: 28, borderRadius: 20, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 15, fontFamily: "Inter_700Bold" },
  emptySub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  list: { gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  itemTitle: { fontSize: 15, fontFamily: "Inter_700Bold", flexShrink: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText: { fontSize: 10, fontFamily: "Inter_700Bold" },
  meta: { fontSize: 12, fontFamily: "Inter_500Medium" },
  amount: { fontSize: 16, fontFamily: "Inter_700Bold", marginTop: 2 },
  receiveBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
  },
  receiveText: { fontSize: 12, fontFamily: "Inter_700Bold" },
});
