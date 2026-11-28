import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";

import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { computeBudgetProgress } from "@/lib/budgets";
import { computeCashflowForecast } from "@/lib/cashflowForecast";
import { formatCurrencyCompact, toIsoDay } from "@/lib/format";

export function FinanceToolsStrip() {
  const colors = useColors();
  const {
    balances,
    accounts,
    transactions,
    transfers,
    cardImports,
    recurring,
    shifts,
    loans,
    loanPayments,
    budgets,
    categories,
  } = useAppData();

  const today = new Date();
  const todayStr = toIsoDay(today);

  const forecast30 = useMemo(() => {
    const f = computeCashflowForecast({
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
    });
    return {
      balance30: f.horizons[0]!.projectedBalance,
      negativeRisk: f.lowestPoint.balance < 0,
    };
  }, [balances.total, accounts, transactions, transfers, cardImports, recurring, shifts, loans, loanPayments, todayStr]);

  const budgetSummary = useMemo(
    () => computeBudgetProgress(budgets, transactions, categories, today.getMonth(), today.getFullYear()),
    [budgets, transactions, categories, todayStr],
  );

  const alertCount = budgetSummary.warningItems.length + budgetSummary.exceededItems.length;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => router.push("/forecast" as never)}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: forecast30.negativeRisk ? colors.destructive + "60" : colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={[styles.iconBox, { backgroundColor: colors.primary + "18" }]}>
            <Feather name="trending-up" size={16} color={colors.primary} />
          </View>
          <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
        </View>
        <Text style={[styles.title, { color: colors.foreground }]}>Saldo Futuro</Text>
        <Text
          numberOfLines={1}
          style={[
            styles.value,
            { color: forecast30.balance30 < 0 ? colors.destructive : colors.income },
          ]}
        >
          {formatCurrencyCompact(forecast30.balance30)}
        </Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]} numberOfLines={1}>
          Previsto em 30 dias
        </Text>
      </Pressable>

      <Pressable
        onPress={() => router.push("/budgets" as never)}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor:
              budgetSummary.exceededItems.length > 0
                ? colors.destructive + "60"
                : alertCount > 0
                  ? "#F59E0B60"
                  : colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={[styles.iconBox, { backgroundColor: "#F59E0B18" }]}>
            <Feather name="sliders" size={16} color="#F59E0B" />
          </View>
          <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
        </View>
        <Text style={[styles.title, { color: colors.foreground }]}>Orçamentos</Text>
        <Text
          numberOfLines={1}
          style={[
            styles.value,
            {
              color:
                budgetSummary.exceededItems.length > 0
                  ? colors.destructive
                  : alertCount > 0
                    ? "#F59E0B"
                    : colors.foreground,
            },
          ]}
        >
          {budgetSummary.items.length === 0
            ? "Configurar"
            : `${Math.round(budgetSummary.overallRatio * 100)}% usado`}
        </Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]} numberOfLines={1}>
          {budgetSummary.items.length === 0
            ? "Tetos por categoria"
            : alertCount > 0
              ? `${alertCount} em alerta`
              : `${budgetSummary.items.length} ${budgetSummary.items.length === 1 ? "teto ativo" : "tetos ativos"}`}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  card: { flex: 1, padding: 14, borderRadius: 18, borderWidth: 1, gap: 4 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  iconBox: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 13, fontFamily: "Inter_700Bold" },
  value: { fontSize: 17, fontFamily: "Inter_700Bold" },
  sub: { fontSize: 11, fontFamily: "Inter_500Medium" },
});
