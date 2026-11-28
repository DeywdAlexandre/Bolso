import React, { useMemo, useState } from "react";
import { Alert, FlatList, Platform, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoalMovementModal } from "@/components/goals/GoalMovementModal";
import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate } from "@/lib/format";
import { computeGoalSummary, simulateExtraContribution } from "@/lib/goals";
import { showToast } from "@/lib/toast";
import type { GoalDeposit } from "@/lib/types";

const EXTRA_BOOST_OPTIONS = [100, 250, 500, 1000];

export default function GoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { goals, goalDeposits, removeGoal, removeGoalDeposit } = useAppData();

  const [movementMode, setMovementMode] = useState<"deposit" | "withdraw" | null>(null);
  const [extraBoost, setExtraBoost] = useState<number>(250);

  const goal = useMemo(() => goals.find((g) => g.id === id), [goals, id]);
  const deposits = useMemo(
    () =>
      goalDeposits
        .filter((d) => d.goalId === id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [goalDeposits, id],
  );

  const summary = useMemo(
    () => (goal ? computeGoalSummary(goal, goalDeposits) : null),
    [goal, goalDeposits],
  );

  const boostSim = useMemo(() => {
    if (!goal || !summary) return null;
    const base = summary.suggestedMonthlyDeposit > 0 ? summary.suggestedMonthlyDeposit : goal.monthlyAmount || 300;
    return simulateExtraContribution(goal, base, extraBoost);
  }, [goal, summary, extraBoost]);

  if (!goal || !summary) return null;

  const isHabit = goal.type === "monthly_habit";
  const totalComposition = summary.netContributed + summary.totalYieldEarned;
  const yieldSharePct =
    totalComposition > 0 ? Math.min(100, Math.round((summary.totalYieldEarned / totalComposition) * 100)) : 0;

  const handleDeleteGoal = () => {
    const perform = () => {
      void removeGoal(goal.id);
      router.back();
    };
    if (Platform.OS === "web") {
      if (window.confirm(`Deseja realmente apagar a meta "${goal.name}"?`)) perform();
    } else {
      Alert.alert("Excluir Meta", `Deseja realmente apagar a meta "${goal.name}"?`, [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: perform },
      ]);
    }
  };

  const handleDeleteDeposit = (dep: GoalDeposit) => {
    const label = dep.type === "withdraw" ? "resgate" : dep.type === "yield" ? "rendimento" : "aporte";
    const msg = `Remover este ${label} de ${formatCurrency(dep.amount)}? O saldo da meta${dep.transactionId ? " e o lançamento no extrato" : ""} serão ajustados.`;
    const perform = async () => {
      await removeGoalDeposit(dep.id);
      showToast("Movimentação removida.", "info");
    };
    if (Platform.OS === "web") {
      if (window.confirm(msg)) void perform();
    } else {
      Alert.alert("Remover movimentação", msg, [
        { text: "Cancelar", style: "cancel" },
        { text: "Remover", style: "destructive", onPress: () => void perform() },
      ]);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar barStyle="light-content" />

      {/* Header Customizado Imersivo */}
      <View style={[styles.topCard, { backgroundColor: goal.color, paddingTop: insets.top }]}>
        <View style={styles.actionHeader}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn} accessibilityLabel="Voltar">
            <Feather name="arrow-left" size={22} color="#fff" />
          </Pressable>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => router.push({ pathname: "/goals/new", params: { id: goal.id } })}
              style={styles.iconBtn}
              accessibilityLabel="Editar meta"
            >
              <Feather name="edit-2" size={18} color="#fff" />
            </Pressable>
            <Pressable onPress={handleDeleteGoal} style={styles.iconBtn} accessibilityLabel="Excluir meta">
              <Feather name="trash-2" size={18} color="#fff" />
            </Pressable>
          </View>
        </View>

        <View style={styles.headerContent}>
          <View style={styles.iconCircle}>
            <Text style={styles.headerIcon}>{goal.icon}</Text>
          </View>
          <Text style={styles.headerTitle}>{goal.name}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
            {goal.isYielding && goal.estimatedYield > 0 && (
              <View style={styles.yieldBadge}>
                <Feather name="trending-up" size={11} color="#fff" />
                <Text style={styles.yieldBadgeText}>{goal.estimatedYield.toFixed(2).replace(".", ",")}% a.m.</Text>
              </View>
            )}
            {summary.isCompleted && (
              <View style={[styles.yieldBadge, { backgroundColor: "rgba(255,255,255,0.28)" }]}>
                <Feather name="check-circle" size={11} color="#fff" />
                <Text style={styles.yieldBadgeText}>Meta atingida!</Text>
              </View>
            )}
          </View>
        </View>

        {!isHabit && (
          <View style={styles.progressSection}>
            <View style={[styles.progressBar, { backgroundColor: "rgba(255,255,255,0.25)" }]}>
              <View style={[styles.progressFill, { backgroundColor: "#fff", width: `${summary.progressPct}%` }]} />
            </View>
            <Text style={styles.progressPct}>
              {summary.progressPct}% concluído · Alvo {formatCurrency(goal.targetAmount || 0)}
            </Text>
          </View>
        )}

        <View style={styles.mainBalance}>
          <Text style={styles.balanceLabel}>SALDO ACUMULADO</Text>
          <Text style={styles.balanceValue}>{formatCurrency(summary.currentAmount)}</Text>
          {!isHabit && summary.remainingAmount > 0 && (
            <Text style={styles.remainingHeaderText}>
              Faltam {formatCurrency(summary.remainingAmount)}
            </Text>
          )}
        </View>
      </View>

      <FlatList
        data={deposits}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.intelligenceSection}>
            {/* Marcos de progresso */}
            {!isHabit && (
              <View style={[styles.milestonesCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {summary.milestones.map((m) => (
                  <View
                    key={m.percent}
                    style={[
                      styles.milestonePill,
                      {
                        backgroundColor: m.reached ? goal.color + "22" : colors.muted,
                        borderColor: m.reached ? goal.color : colors.border,
                      },
                    ]}
                  >
                    <Feather
                      name={m.reached ? "check" : "circle"}
                      size={11}
                      color={m.reached ? goal.color : colors.mutedForeground}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: "Inter_700Bold",
                        color: m.reached ? goal.color : colors.mutedForeground,
                      }}
                    >
                      {m.percent}%
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Resumo Aportes × Rendimentos */}
            <View style={styles.summaryRow}>
              <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.summaryIndicator, { backgroundColor: colors.primary }]} />
                <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>Aportes Líquidos</Text>
                <Text style={[styles.summaryValue, { color: colors.foreground }]}>
                  {formatCurrency(summary.netContributed)}
                </Text>
              </View>
              <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={[styles.summaryIndicator, { backgroundColor: colors.income }]} />
                <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>Rendimentos</Text>
                <Text style={[styles.summaryValue, { color: colors.income }]}>
                  + {formatCurrency(summary.totalYieldEarned)}
                </Text>
              </View>
            </View>

            {/* Barra de composição visual quando há rendimento */}
            {summary.totalYieldEarned > 0 && (
              <View style={[styles.compCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                  <Text style={{ fontSize: 11, fontFamily: "Inter_600SemiBold", color: colors.mutedForeground }}>
                    Seu esforço ({100 - yieldSharePct}%)
                  </Text>
                  <Text style={{ fontSize: 11, fontFamily: "Inter_700Bold", color: colors.income }}>
                    Juros ({yieldSharePct}%)
                  </Text>
                </View>
                <View style={[styles.compBar, { backgroundColor: colors.primary }]}>
                  <View style={{ width: `${yieldSharePct}%`, height: "100%", backgroundColor: colors.income }} />
                </View>
              </View>
            )}

            {goal.notes ? (
              <View style={[styles.noteCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name="file-text" size={14} color={colors.mutedForeground} />
                <Text style={{ flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: colors.foreground }}>
                  {goal.notes}
                </Text>
              </View>
            ) : null}

            {/* Projeções ou Ajuste Automático */}
            {isHabit ? (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardHeader}>
                  <Feather name="bar-chart-2" size={16} color={colors.primary} />
                  <Text style={[styles.cardTitle, { color: colors.primary }]}>Projeção com Rendimentos</Text>
                </View>
                <View style={styles.projectionGrid}>
                  <ProjectionItem label="Daqui a 1 ano" value={summary.projection1y} color={colors.foreground} />
                  <ProjectionItem label="Daqui a 2 anos" value={summary.projection2y} color={colors.foreground} isBold />
                  <ProjectionItem label="Daqui a 5 anos" value={summary.projection5y} color={colors.primary} />
                  <ProjectionItem label="Daqui a 10 anos" value={summary.projection10y} color={colors.income} isLarge />
                </View>
              </View>
            ) : (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardHeader}>
                  <Feather name="zap" size={16} color={colors.primary} />
                  <Text style={[styles.cardTitle, { color: colors.primary }]}>Plano Mensal</Text>
                </View>
                {summary.isCompleted ? (
                  <Text style={{ fontSize: 14, fontFamily: "Inter_600SemiBold", color: colors.income }}>
                    Parabéns! Você atingiu 100% do objetivo de {formatCurrency(goal.targetAmount || 0)}.
                  </Text>
                ) : (
                  <>
                    <Text style={[styles.cardDesc, { color: colors.foreground }]}>
                      Para alcançar {formatCurrency(goal.targetAmount || 0)} no prazo:
                    </Text>
                    <Text style={[styles.suggestedAmount, { color: colors.primary }]}>
                      {formatCurrency(summary.suggestedMonthlyDeposit)}/mês
                    </Text>
                    <Text style={[styles.remainingText, { color: colors.mutedForeground }]}>
                      Prazo restante: {summary.remainingMonths} {summary.remainingMonths === 1 ? "mês" : "meses"}
                    </Text>
                  </>
                )}
              </View>
            )}

            {/* Simulador "E se eu aportar mais?" */}
            {boostSim && !summary.isCompleted && (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardHeader}>
                  <Feather name="fast-forward" size={16} color={colors.income} />
                  <Text style={[styles.cardTitle, { color: colors.income }]}>E se eu guardar mais?</Text>
                </View>
                <View style={styles.boostChips}>
                  {EXTRA_BOOST_OPTIONS.map((opt) => {
                    const active = extraBoost === opt;
                    return (
                      <Pressable
                        key={opt}
                        onPress={() => setExtraBoost(opt)}
                        style={[
                          styles.boostChip,
                          {
                            backgroundColor: active ? colors.income + "20" : colors.background,
                            borderColor: active ? colors.income : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontFamily: "Inter_700Bold",
                            color: active ? colors.income : colors.mutedForeground,
                          }}
                        >
                          +R$ {opt}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {!isHabit && boostSim.boostedMonths != null ? (
                  <Text style={{ fontSize: 13, fontFamily: "Inter_500Medium", color: colors.foreground, lineHeight: 20 }}>
                    Guardando <Text style={{ fontFamily: "Inter_700Bold" }}>{formatCurrency(boostSim.boostedMonthly)}/mês</Text>, você chega lá em{" "}
                    <Text style={{ fontFamily: "Inter_700Bold", color: colors.income }}>
                      {boostSim.boostedMonths} {boostSim.boostedMonths === 1 ? "mês" : "meses"}
                    </Text>
                    {boostSim.monthsSaved > 0
                      ? ` (${boostSim.monthsSaved} ${boostSim.monthsSaved === 1 ? "mês" : "meses"} antes do previsto!).`
                      : "."}
                  </Text>
                ) : (
                  <Text style={{ fontSize: 13, fontFamily: "Inter_500Medium", color: colors.foreground, lineHeight: 20 }}>
                    Com +{formatCurrency(extraBoost)}/mês, você acumula{" "}
                    <Text style={{ fontFamily: "Inter_700Bold", color: colors.income }}>
                      +{formatCurrency(boostSim.extraIn1y)}
                    </Text>{" "}
                    em 1 ano e{" "}
                    <Text style={{ fontFamily: "Inter_700Bold", color: colors.income }}>
                      +{formatCurrency(boostSim.extraIn5y)}
                    </Text>{" "}
                    em 5 anos.
                  </Text>
                )}
              </View>
            )}

            <Text style={[styles.historyTitle, { color: colors.foreground }]}>
              Atividade da Meta ({deposits.length})
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={{ textAlign: "center", color: colors.mutedForeground, fontSize: 13, paddingVertical: 16 }}>
            Nenhum aporte registrado ainda. Comece tocando em "Aportar" abaixo!
          </Text>
        }
        renderItem={({ item }) => {
          const isYield = item.type === "yield";
          const isWithdraw = item.type === "withdraw";
          const iconBg = isYield
            ? colors.income + "18"
            : isWithdraw
              ? colors.expense + "18"
              : colors.primary + "18";
          const iconColor = isYield ? colors.income : isWithdraw ? colors.expense : colors.primary;
          const iconName = isYield ? "trending-up" : isWithdraw ? "arrow-up-right" : "arrow-down-left";
          const label = isYield ? "Rendimento" : isWithdraw ? "Resgate" : "Aporte";

          return (
            <View style={[styles.depositRow, { borderBottomColor: colors.border }]}>
              <View style={[styles.depositIcon, { backgroundColor: iconBg }]}>
                <Feather name={iconName} size={15} color={iconColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.depositNote, { color: colors.foreground }]}>{label}</Text>
                <Text style={[styles.depositDate, { color: colors.mutedForeground }]}>
                  {formatDate(item.date)}
                  {item.notes ? ` · ${item.notes}` : ""}
                </Text>
              </View>
              <Text
                style={[
                  styles.depositAmount,
                  { color: isYield ? colors.income : isWithdraw ? colors.expense : colors.foreground },
                ]}
              >
                {isWithdraw ? "-" : "+"} {formatCurrency(item.amount)}
              </Text>
              <Pressable
                onPress={() => handleDeleteDeposit(item)}
                hitSlop={10}
                style={{ padding: 6 }}
                accessibilityLabel="Remover movimentação"
              >
                <Feather name="trash-2" size={14} color={colors.mutedForeground} />
              </Pressable>
            </View>
          );
        }}
      />

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.background + "e8" }]}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {summary.currentAmount > 0 && (
            <Pressable
              onPress={() => setMovementMode("withdraw")}
              style={({ pressed }) => [
                styles.withdrawBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Feather name="arrow-up-right" size={18} color={colors.expense} />
              <Text style={[styles.withdrawBtnText, { color: colors.foreground }]}>Resgatar</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setMovementMode("deposit")}
            style={({ pressed }) => [
              styles.depositBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Feather name="plus" size={20} color={colors.primaryForeground} />
            <Text style={[styles.depositBtnText, { color: colors.primaryForeground }]}>Aportar</Text>
          </Pressable>
        </View>
      </View>

      <GoalMovementModal
        goal={movementMode ? goal : null}
        mode={movementMode ?? "deposit"}
        suggestedAmount={summary.suggestedMonthlyDeposit}
        onClose={() => setMovementMode(null)}
      />
    </View>
  );
}

function ProjectionItem({
  label,
  value,
  color,
  isBold,
  isLarge,
}: {
  label: string;
  value: number;
  color: string;
  isBold?: boolean;
  isLarge?: boolean;
}) {
  return (
    <View style={styles.projectionItem}>
      <Text style={[styles.projLabel, { color: "#94A3B8" }]}>{label}</Text>
      <Text
        style={[
          styles.projValue,
          {
            color,
            fontFamily: isBold || isLarge ? "Inter_700Bold" : "Inter_600SemiBold",
            fontSize: isLarge ? 17 : 14,
          },
        ]}
      >
        {formatCurrency(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topCard: { paddingHorizontal: 20, paddingBottom: 34, borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  actionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", height: 48, marginBottom: 6 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.16)" },
  headerContent: { alignItems: "center", marginBottom: 16 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center", marginBottom: 10 },
  headerIcon: { fontSize: 32 },
  headerTitle: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "center" },
  yieldBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.2)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  yieldBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold", color: "#fff" },
  progressSection: { width: "100%", alignItems: "center", marginBottom: 16 },
  progressBar: { width: "84%", height: 7, borderRadius: 4, overflow: "hidden", marginBottom: 6 },
  progressFill: { height: "100%", borderRadius: 4 },
  progressPct: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#fff", opacity: 0.92 },
  mainBalance: { alignItems: "center" },
  balanceLabel: { fontSize: 10, fontFamily: "Inter_700Bold", color: "rgba(255,255,255,0.8)", letterSpacing: 1.4 },
  balanceValue: { fontSize: 34, fontFamily: "Inter_700Bold", color: "#fff", marginTop: 2 },
  remainingHeaderText: { fontSize: 12, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.85)", marginTop: 2 },
  intelligenceSection: { marginBottom: 14, gap: 14 },
  milestonesCard: { flexDirection: "row", gap: 8, padding: 10, borderRadius: 18, borderWidth: 1 },
  milestonePill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 7, borderRadius: 12, borderWidth: 1 },
  summaryRow: { flexDirection: "row", gap: 12 },
  summaryCard: { flex: 1, padding: 15, borderRadius: 20, borderWidth: 1, position: "relative", overflow: "hidden" },
  summaryLabel: { fontSize: 10, fontFamily: "Inter_700Bold", textTransform: "uppercase", marginBottom: 6 },
  summaryValue: { fontSize: 16, fontFamily: "Inter_700Bold" },
  summaryIndicator: { position: "absolute", top: 0, left: 0, width: 4, height: "100%" },
  compCard: { padding: 14, borderRadius: 18, borderWidth: 1 },
  compBar: { height: 8, borderRadius: 4, overflow: "hidden", flexDirection: "row", justifyContent: "flex-end" },
  noteCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 16, borderWidth: 1 },
  card: { padding: 18, borderRadius: 22, borderWidth: 1 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  cardTitle: { fontSize: 11, fontFamily: "Inter_700Bold", textTransform: "uppercase", letterSpacing: 0.5 },
  cardDesc: { fontSize: 13, marginBottom: 8 },
  projectionGrid: { gap: 10 },
  projectionItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  projLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  projValue: { fontSize: 14 },
  suggestedAmount: { fontSize: 26, fontFamily: "Inter_700Bold", marginBottom: 4 },
  remainingText: { fontSize: 12 },
  boostChips: { flexDirection: "row", gap: 8, marginBottom: 12 },
  boostChip: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  historyTitle: { fontSize: 17, fontFamily: "Inter_700Bold", marginTop: 8 },
  depositRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  depositIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  depositDate: { fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2 },
  depositNote: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  depositAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: 12 },
  withdrawBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderRadius: 18,
    borderWidth: 1,
  },
  withdrawBtnText: { fontSize: 14, fontFamily: "Inter_700Bold" },
  depositBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 18,
  },
  depositBtnText: { fontSize: 15, fontFamily: "Inter_700Bold" },
});
