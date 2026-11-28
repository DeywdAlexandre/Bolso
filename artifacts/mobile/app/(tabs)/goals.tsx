import React, { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyState } from "@/components/EmptyState";
import { GoalMovementModal } from "@/components/goals/GoalMovementModal";
import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency } from "@/lib/format";
import { computeGoalSummary, type GoalSummary } from "@/lib/goals";
import type { Goal } from "@/lib/types";

type GoalFilter = "all" | "active" | "completed" | "habit";

export default function GoalsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { goals, goalDeposits } = useAppData();

  const [filter, setFilter] = useState<GoalFilter>("all");
  const [quickDepositGoal, setQuickDepositGoal] = useState<{ goal: Goal; suggested: number } | null>(null);

  const topPad = Platform.OS === "web" ? 15 : insets.top;

  const enriched = useMemo(
    () => goals.map((g) => ({ goal: g, summary: computeGoalSummary(g, goalDeposits) })),
    [goals, goalDeposits],
  );

  const totals = useMemo(() => {
    let saved = 0;
    let yieldTotal = 0;
    let completed = 0;
    let active = 0;
    for (const item of enriched) {
      saved += item.summary.currentAmount;
      yieldTotal += item.summary.totalYieldEarned;
      if (item.summary.isCompleted) completed++;
      else active++;
    }
    return { saved, yieldTotal, completed, active };
  }, [enriched]);

  const filtered = useMemo(() => {
    switch (filter) {
      case "active":
        return enriched.filter((e) => !e.summary.isCompleted && e.goal.type === "target_value");
      case "completed":
        return enriched.filter((e) => e.summary.isCompleted);
      case "habit":
        return enriched.filter((e) => e.goal.type === "monthly_habit");
      default:
        return enriched;
    }
  }, [enriched, filter]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBackground, { backgroundColor: colors.primary, height: topPad + 146 }]} />

      <View style={[styles.header, { paddingTop: topPad + 12 }]}>
        <View>
          <Text style={[styles.subtitle, { color: colors.primaryForeground + "cc" }]}>Meu Futuro</Text>
          <Text style={[styles.title, { color: colors.primaryForeground }]}>Metas & Sonhos</Text>
        </View>
        <View style={styles.headerBadge}>
          <Text style={[styles.badgeLabel, { color: colors.primaryForeground + "aa" }]}>Total Poupado</Text>
          <Text style={[styles.badgeValue, { color: colors.primaryForeground }]}>
            {formatCurrency(totals.saved)}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: 120, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        {goals.length > 0 && (
          <>
            {/* Resumo geral */}
            <View style={[styles.statsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: colors.primary }]}>{totals.active}</Text>
                <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>Em andamento</Text>
              </View>
              <View style={[styles.statDiv, { backgroundColor: colors.border }]} />
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: colors.income }]}>{totals.completed}</Text>
                <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>Concluídas</Text>
              </View>
              <View style={[styles.statDiv, { backgroundColor: colors.border }]} />
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: colors.income }]} numberOfLines={1}>
                  +{formatCurrency(totals.yieldTotal)}
                </Text>
                <Text style={[styles.statLbl, { color: colors.mutedForeground }]}>Rendimentos</Text>
              </View>
            </View>

            {/* Filtros */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(
                [
                  { key: "all", label: `Todas (${goals.length})` },
                  { key: "active", label: "Em andamento" },
                  { key: "completed", label: `Concluídas (${totals.completed})` },
                  { key: "habit", label: "Hábitos" },
                ] as const
              ).map((f) => {
                const active = filter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setFilter(f.key)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.primary : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: "Inter_600SemiBold",
                        color: active ? colors.primaryForeground : colors.mutedForeground,
                      }}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {goals.length === 0 ? (
          <View style={{ paddingTop: 32 }}>
            <EmptyState
              icon="flag"
              title="Comece seu primeiro sonho"
              description="Crie sua reserva de emergência automática, planeje uma viagem ou monte um hábito mensal com rendimento."
            />
            <Pressable
              onPress={() => router.push("/goals/new")}
              style={[styles.createBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.createBtnText, { color: colors.primaryForeground }]}>
                Criar minha primeira meta
              </Text>
            </Pressable>
          </View>
        ) : filtered.length === 0 ? (
          <View style={[styles.emptyFilterCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ fontSize: 13, fontFamily: "Inter_500Medium", color: colors.mutedForeground }}>
              Nenhuma meta neste filtro.
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {filtered.map(({ goal, summary }) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                summary={summary}
                onQuickDeposit={() =>
                  setQuickDepositGoal({ goal, suggested: summary.suggestedMonthlyDeposit })
                }
              />
            ))}
          </View>
        )}
      </ScrollView>

      {goals.length > 0 && (
        <Pressable
          onPress={() => router.push("/goals/new")}
          accessibilityLabel="Criar nova meta"
          style={[styles.fab, { backgroundColor: colors.primary, bottom: insets.bottom + 12 }]}
        >
          <Feather name="plus" size={24} color={colors.primaryForeground} />
        </Pressable>
      )}

      <GoalMovementModal
        goal={quickDepositGoal?.goal ?? null}
        mode="deposit"
        suggestedAmount={quickDepositGoal?.suggested}
        onClose={() => setQuickDepositGoal(null)}
      />
    </View>
  );
}

function GoalCard({
  goal,
  summary,
  onQuickDeposit,
}: {
  goal: Goal;
  summary: GoalSummary;
  onQuickDeposit: () => void;
}) {
  const colors = useColors();
  const accent = goal.color || colors.primary;

  return (
    <Pressable
      onPress={() => router.push({ pathname: "/goals/[id]", params: { id: goal.id } })}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: summary.isCompleted ? colors.income + "70" : colors.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={styles.cardHeader}>
        <View style={[styles.iconBox, { backgroundColor: accent + "18" }]}>
          <Text style={{ fontSize: 22 }}>{goal.icon}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={[styles.goalName, { color: colors.foreground }]} numberOfLines={1}>
              {goal.name}
            </Text>
            {summary.isCompleted && (
              <View style={[styles.donePill, { backgroundColor: colors.income + "20" }]}>
                <Feather name="check" size={10} color={colors.income} />
                <Text style={{ fontSize: 10, fontFamily: "Inter_700Bold", color: colors.income }}>100%</Text>
              </View>
            )}
          </View>
          <Text style={[styles.goalType, { color: colors.mutedForeground }]}>
            {goal.type === "target_value"
              ? summary.isCompleted
                ? "Objetivo alcançado"
                : `Sugerido: ${formatCurrency(summary.suggestedMonthlyDeposit)}/mês · ${summary.remainingMonths}m`
              : `Hábito: ${formatCurrency(goal.monthlyAmount || 0)}/mês`}
          </Text>
        </View>

        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            onQuickDeposit();
          }}
          hitSlop={8}
          accessibilityLabel={`Aportar em ${goal.name}`}
          style={({ pressed }) => [
            styles.quickAddBtn,
            { backgroundColor: accent + "18", opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Feather name="plus" size={14} color={accent} />
          <Text style={{ fontSize: 11, fontFamily: "Inter_700Bold", color: accent }}>Aportar</Text>
        </Pressable>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.amountRow}>
          <Text style={[styles.currentAmount, { color: accent }]}>
            {formatCurrency(summary.currentAmount)}
          </Text>
          {goal.targetAmount ? (
            <Text style={[styles.targetAmount, { color: colors.mutedForeground }]}>
              {" "}de {formatCurrency(goal.targetAmount)}
            </Text>
          ) : null}
        </View>

        {goal.targetAmount ? (
          <View style={styles.progressContainer}>
            <View style={[styles.progressBar, { backgroundColor: colors.muted }]}>
              <View style={[styles.progressFill, { backgroundColor: accent, width: `${summary.progressPct}%` }]} />
            </View>
            <Text style={[styles.progressText, { color: colors.foreground }]}>{summary.progressPct}%</Text>
          </View>
        ) : (
          <View style={styles.habitInfo}>
            <Feather name="trending-up" size={12} color={colors.income} />
            <Text style={[styles.habitText, { color: colors.mutedForeground }]}>
              Em 1 ano: <Text style={{ fontFamily: "Inter_700Bold", color: colors.foreground }}>{formatCurrency(summary.projection1y)}</Text>
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBackground: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  title: { fontSize: 26, fontFamily: "Inter_700Bold", letterSpacing: -0.5 },
  subtitle: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 2 },
  headerBadge: { alignItems: "flex-end" },
  badgeLabel: { fontSize: 10, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  badgeValue: { fontSize: 18, fontFamily: "Inter_700Bold" },
  statsCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  statBox: { flex: 1, alignItems: "center", minWidth: 0 },
  statVal: { fontSize: 15, fontFamily: "Inter_700Bold" },
  statLbl: { fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2 },
  statDiv: { width: 1, height: 28 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 12, borderWidth: 1 },
  emptyFilterCard: { padding: 24, borderRadius: 18, borderWidth: 1, alignItems: "center" },
  grid: { gap: 14 },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  iconBox: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  goalName: { fontSize: 16, fontFamily: "Inter_700Bold", flexShrink: 1 },
  donePill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  goalType: { fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2 },
  quickAddBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  cardBody: { gap: 10 },
  amountRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap" },
  currentAmount: { fontSize: 20, fontFamily: "Inter_700Bold" },
  targetAmount: { fontSize: 13, fontFamily: "Inter_500Medium" },
  progressContainer: { flexDirection: "row", alignItems: "center", gap: 10 },
  progressBar: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  progressText: { fontSize: 12, fontFamily: "Inter_700Bold", minWidth: 34, textAlign: "right" },
  habitInfo: { flexDirection: "row", alignItems: "center", gap: 6 },
  habitText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  createBtn: {
    marginTop: 20,
    paddingVertical: 15,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignSelf: "center",
  },
  createBtnText: { fontSize: 15, fontFamily: "Inter_700Bold" },
});
