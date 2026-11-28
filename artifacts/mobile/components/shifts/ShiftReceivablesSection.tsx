import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, toIsoDay } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import { summarizeUnpaidShifts } from "@/lib/shiftSwaps";
import type { Shift } from "@/lib/types";

type Props = {
  shifts: Shift[];
  onReceive: (shifts: Shift[]) => void;
};

export function ShiftReceivablesSection({ shifts, onReceive }: Props) {
  const colors = useColors();
  const [payerFilter, setPayerFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const todayStr = toIsoDay(new Date());

  const summary = useMemo(() => summarizeUnpaidShifts(shifts, todayStr, 30), [shifts, todayStr]);

  const filteredItems = useMemo(() => {
    if (payerFilter === "all") return summary.items;
    return summary.items.filter((i) => i.payer === payerFilter);
  }, [summary.items, payerFilter]);

  const filteredTotal = useMemo(
    () => roundMoney(filteredItems.reduce((s, i) => s + i.amount, 0)),
    [filteredItems],
  );

  const selectedItems = useMemo(
    () => filteredItems.filter((i) => selectedIds.has(i.shift.id)),
    [filteredItems, selectedIds],
  );
  const selectedTotal = useMemo(
    () => roundMoney(selectedItems.reduce((s, i) => s + i.amount, 0)),
    [selectedItems],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatch = (list: Shift[]) => {
    setSelectedIds(new Set());
    onReceive(list);
  };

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
            onPress={() => {
              setPayerFilter("all");
              setSelectedIds(new Set());
            }}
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
                onPress={() => {
                  setPayerFilter(p.payer);
                  setSelectedIds(new Set());
                }}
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

      {/* Ação de recebimento em lote */}
      {filteredItems.length > 1 && (
        <View style={styles.batchBar}>
          <Pressable
            onPress={() =>
              handleBatch(
                selectedItems.length > 0
                  ? selectedItems.map((i) => i.shift)
                  : filteredItems.map((i) => i.shift),
              )
            }
            style={({ pressed }) => [
              styles.batchBtn,
              { backgroundColor: colors.income + "1F", borderColor: colors.income + "55", opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <Feather name="layers" size={15} color={colors.income} />
            <Text style={[styles.batchText, { color: colors.income }]}>
              {selectedItems.length > 0
                ? `Receber ${selectedItems.length} selecionados (${formatCurrency(selectedTotal)})`
                : `Receber todos os ${filteredItems.length} (${formatCurrency(filteredTotal)})`}
            </Text>
          </Pressable>
          {selectedItems.length > 0 && (
            <Pressable
              onPress={() => setSelectedIds(new Set())}
              hitSlop={8}
              style={[styles.clearSelBtn, { backgroundColor: colors.muted }]}
            >
              <Feather name="x" size={14} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>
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
          {filteredItems.map(({ shift, payer, amount, daysSince, isOverdue }) => {
            const isSelected = selectedIds.has(shift.id);
            return (
              <Pressable
                key={shift.id}
                onPress={() => filteredItems.length > 1 && toggleSelect(shift.id)}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: isSelected
                      ? colors.primary
                      : isOverdue
                        ? colors.destructive + "60"
                        : colors.border,
                  },
                ]}
              >
                {filteredItems.length > 1 && (
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: isSelected ? colors.primary : colors.mutedForeground,
                        backgroundColor: isSelected ? colors.primary : "transparent",
                      },
                    ]}
                  >
                    {isSelected && <Feather name="check" size={12} color={colors.primaryForeground} />}
                  </View>
                )}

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
                  onPress={() => onReceive([shift])}
                  style={({ pressed }) => [
                    styles.receiveBtn,
                    { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Feather name="dollar-sign" size={14} color={colors.primaryForeground} />
                  <Text style={[styles.receiveText, { color: colors.primaryForeground }]}>Receber</Text>
                </Pressable>
              </Pressable>
            );
          })}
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
  batchBar: { flexDirection: "row", alignItems: "center", gap: 8 },
  batchBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  batchText: { fontSize: 12.5, fontFamily: "Inter_700Bold" },
  clearSelBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: { padding: 28, borderRadius: 20, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 15, fontFamily: "Inter_700Bold" },
  emptySub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  list: { gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.8,
    alignItems: "center",
    justifyContent: "center",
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
