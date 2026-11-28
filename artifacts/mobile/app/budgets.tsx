import React, { useMemo, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Stack } from "expo-router";

import { IconCircle } from "@/components/IconCircle";
import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { computeBudgetProgress, type BudgetStatus } from "@/lib/budgets";
import { formatCurrency, getMonthName, parseDecimalPtBr } from "@/lib/format";

export default function BudgetsScreen() {
  const colors = useColors();
  const { budgets, transactions, categories, upsertBudget, removeBudget } = useAppData();

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [limitText, setLimitText] = useState("");

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === "expense"),
    [categories],
  );

  const summary = useMemo(
    () => computeBudgetProgress(budgets, transactions, categories, month, year),
    [budgets, transactions, categories, month, year],
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setMonth(d.getMonth());
    setYear(d.getFullYear());
  };

  const statusColor = (status: BudgetStatus) => {
    if (status === "exceeded") return colors.destructive;
    if (status === "warning") return "#F59E0B";
    return colors.income;
  };

  const openEditor = (categoryId?: string, currentLimit?: number) => {
    const targetCat = categoryId ?? expenseCategories[0]?.id ?? "";
    setSelectedCategoryId(targetCat);
    setLimitText(currentLimit ? currentLimit.toFixed(2).replace(".", ",") : "");
    setModalOpen(true);
  };

  const handleSave = async () => {
    const limit = parseDecimalPtBr(limitText);
    if (!selectedCategoryId) {
      Alert.alert("Confira os dados", "Escolha uma categoria de despesa.");
      return;
    }
    if (limit <= 0) {
      Alert.alert("Confira os dados", "Informe um limite mensal maior que zero.");
      return;
    }
    await upsertBudget(selectedCategoryId, limit);
    setModalOpen(false);
    setLimitText("");
  };

  const confirmRemove = (id: string, name: string) => {
    const msg = `Remover o orçamento de "${name}"?`;
    if (Platform.OS === "web") {
      if (window.confirm(msg)) void removeBudget(id);
    } else {
      Alert.alert("Remover Orçamento", msg, [
        { text: "Cancelar", style: "cancel" },
        { text: "Remover", style: "destructive", onPress: () => void removeBudget(id) },
      ]);
    }
  };

  const overallStatus: BudgetStatus =
    summary.overallRatio >= 1 ? "exceeded" : summary.overallRatio >= 0.8 ? "warning" : "ok";

  return (
    <>
      <Stack.Screen options={{ title: "Orçamentos Mensais" }} />
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          {/* Navegação de mês */}
          <View style={styles.monthRow}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              hitSlop={12}
              style={[styles.arrow, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Feather name="chevron-left" size={20} color={colors.foreground} />
            </Pressable>
            <Text style={[styles.monthTitle, { color: colors.foreground }]}>
              {getMonthName(month)} {year}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              hitSlop={12}
              style={[styles.arrow, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Feather name="chevron-right" size={20} color={colors.foreground} />
            </Pressable>
          </View>

          {/* Resumo consolidado */}
          {summary.items.length > 0 && (
            <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.summaryTop}>
                <View>
                  <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>Gasto nos tetos</Text>
                  <Text style={[styles.summaryVal, { color: statusColor(overallStatus) }]}>
                    {formatCurrency(summary.totalSpent)}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>Teto total</Text>
                  <Text style={[styles.summaryVal, { color: colors.foreground }]}>
                    {formatCurrency(summary.totalLimit)}
                  </Text>
                </View>
              </View>
              <View style={[styles.track, { backgroundColor: colors.muted }]}>
                <View
                  style={{
                    width: `${Math.min(100, Math.round(summary.overallRatio * 100))}%`,
                    height: "100%",
                    backgroundColor: statusColor(overallStatus),
                    borderRadius: 6,
                  }}
                />
              </View>
              <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
                {summary.exceededItems.length > 0
                  ? `${summary.exceededItems.length} ${summary.exceededItems.length === 1 ? "categoria estourou" : "categorias estouraram"} o teto.`
                  : summary.warningItems.length > 0
                    ? `${summary.warningItems.length} ${summary.warningItems.length === 1 ? "categoria passou" : "categorias passaram"} de 80% do limite.`
                    : "Todos os orçamentos sob controle."}
              </Text>
            </View>
          )}

          {/* Lista de categorias com orçamento */}
          {summary.items.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="sliders" size={34} color={colors.primary} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Defina seus tetos mensais</Text>
              <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                Crie limites por categoria (ex.: Alimentação R$ 1.000, Lazer R$ 400). O app muda a cor da barra aos 80% e o Finn te avisa no briefing matinal.
              </Text>
              <Pressable
                onPress={() => openEditor()}
                style={({ pressed }) => [styles.primaryBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
              >
                <Feather name="plus" size={16} color={colors.primaryForeground} />
                <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>Criar primeiro orçamento</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.list}>
              {summary.items.map((item) => {
                const barColor = statusColor(item.status);
                return (
                  <Pressable
                    key={item.budget.id}
                    onPress={() => openEditor(item.budget.categoryId, item.limit)}
                    style={({ pressed }) => [
                      styles.budgetCard,
                      {
                        backgroundColor: colors.card,
                        borderColor: item.status === "exceeded" ? colors.destructive + "60" : colors.border,
                        opacity: pressed ? 0.9 : 1,
                      },
                    ]}
                  >
                    <View style={styles.budgetHeader}>
                      <IconCircle name={item.categoryIcon} color={item.categoryColor} size={38} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.catName, { color: colors.foreground }]}>{item.categoryName}</Text>
                        <Text style={[styles.catMeta, { color: colors.mutedForeground }]}>
                          {formatCurrency(item.spent)} de {formatCurrency(item.limit)}
                        </Text>
                      </View>
                      <View style={[styles.pctBadge, { backgroundColor: barColor + "20" }]}>
                        <Text style={[styles.pctText, { color: barColor }]}>{item.percent}%</Text>
                      </View>
                      <Pressable
                        onPress={() => confirmRemove(item.budget.id, item.categoryName)}
                        hitSlop={10}
                        style={{ padding: 4 }}
                      >
                        <Feather name="trash-2" size={15} color={colors.mutedForeground} />
                      </Pressable>
                    </View>

                    <View style={[styles.track, { backgroundColor: colors.muted }]}>
                      <View
                        style={{
                          width: `${Math.min(100, item.percent)}%`,
                          height: "100%",
                          backgroundColor: barColor,
                          borderRadius: 6,
                        }}
                      />
                    </View>

                    <Text style={[styles.remainingText, { color: item.remaining < 0 ? colors.destructive : colors.mutedForeground }]}>
                      {item.remaining >= 0
                        ? `Restam ${formatCurrency(item.remaining)} neste mês`
                        : `Excedido em ${formatCurrency(Math.abs(item.remaining))}`}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => openEditor()}
                style={({ pressed }) => [
                  styles.addMoreBtn,
                  { borderColor: colors.primary, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Feather name="plus" size={16} color={colors.primary} />
                <Text style={[styles.addMoreText, { color: colors.primary }]}>Adicionar / Editar teto</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>

        {/* Modal Criar/Editar Teto */}
        <Modal visible={modalOpen} transparent animationType="slide">
          <View style={styles.modalBg}>
            <View style={[styles.modalCard, { backgroundColor: colors.background }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>Teto Mensal</Text>
                <Pressable onPress={() => setModalOpen(false)} hitSlop={12}>
                  <Feather name="x" size={24} color={colors.foreground} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
                <View style={{ gap: 8 }}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Categoria de despesa</Text>
                  <View style={styles.catGrid}>
                    {expenseCategories.map((cat) => {
                      const active = selectedCategoryId === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          onPress={() => {
                            setSelectedCategoryId(cat.id);
                            const existing = budgets.find((b) => b.categoryId === cat.id);
                            if (existing) setLimitText(existing.monthlyLimit.toFixed(2).replace(".", ","));
                          }}
                          style={[
                            styles.catPill,
                            {
                              backgroundColor: active ? colors.primary + "20" : colors.card,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <View style={[styles.dot, { backgroundColor: cat.color }]} />
                          <Text style={[styles.catPillText, { color: colors.foreground }]} numberOfLines={1}>
                            {cat.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Limite mensal (R$)</Text>
                  <TextInput
                    value={limitText}
                    onChangeText={setLimitText}
                    keyboardType="numeric"
                    placeholder="Ex: 1000,00"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                  />
                </View>

                <Pressable
                  onPress={handleSave}
                  style={({ pressed }) => [styles.primaryBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
                >
                  <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>Salvar Orçamento</Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { padding: 20, gap: 16, paddingBottom: 60 },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  arrow: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  monthTitle: { fontSize: 19, fontFamily: "Inter_700Bold" },
  summaryCard: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 10 },
  summaryTop: { flexDirection: "row", justifyContent: "space-between" },
  summaryLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  summaryVal: { fontSize: 19, fontFamily: "Inter_700Bold", marginTop: 2 },
  summaryHint: { fontSize: 12, fontFamily: "Inter_500Medium" },
  track: { height: 9, borderRadius: 6, overflow: "hidden" },
  emptyCard: { padding: 28, borderRadius: 22, borderWidth: 1, alignItems: "center", gap: 12 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  emptySub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 19 },
  primaryBtn: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 14, fontFamily: "Inter_700Bold" },
  list: { gap: 12 },
  budgetCard: { padding: 16, borderRadius: 18, borderWidth: 1, gap: 10 },
  budgetHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  catName: { fontSize: 15, fontFamily: "Inter_700Bold" },
  catMeta: { fontSize: 12, fontFamily: "Inter_500Medium" },
  pctBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  pctText: { fontSize: 12, fontFamily: "Inter_700Bold" },
  remainingText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  addMoreBtn: {
    height: 46,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  addMoreText: { fontSize: 14, fontFamily: "Inter_700Bold" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalCard: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, maxHeight: "88%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catPill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  catPillText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  input: { height: 50, borderRadius: 14, borderWidth: 1, paddingHorizontal: 16, fontSize: 18, fontFamily: "Inter_700Bold" },
});
