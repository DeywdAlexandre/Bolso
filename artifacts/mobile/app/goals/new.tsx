import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, parseDecimalPtBr } from "@/lib/format";
import {
  estimateEmergencyFundTarget,
  futureValue,
  GOAL_TEMPLATES,
  requiredMonthlyDeposit,
  type GoalTemplate,
} from "@/lib/goals";
import { showToast } from "@/lib/toast";
import type { GoalType } from "@/lib/types";

const EMOJIS = ["💰", "🛡️", "🚗", "🏠", "✈️", "💍", "🎓", "🎮", "🎸", "📱", "🏖️", "👶", "🚲"];
const COLORS = ["#22C55E", "#3B82F6", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#06B6D4", "#64748B"];
const MONTH_PRESETS = [6, 12, 24, 36, 60];

const RATES = {
  none: 0,
  poupanca: 0.5,
  cdi_100: 0.9,
};

export default function NewGoalScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { goals, transactions, addGoal, updateGoal } = useAppData();

  const editingGoal = useMemo(() => (id ? goals.find((g) => g.id === id) : undefined), [goals, id]);
  const isEditing = Boolean(editingGoal);

  const emergencyEstimate = useMemo(
    () => estimateEmergencyFundTarget(transactions, 6),
    [transactions],
  );

  const [name, setName] = useState("");
  const [icon, setIcon] = useState(EMOJIS[0]!);
  const [color, setColor] = useState(COLORS[0]!);
  const [type, setType] = useState<GoalType>("target_value");

  const [targetAmount, setTargetAmount] = useState("");
  const [months, setMonths] = useState("12");
  const [monthlyAmount, setMonthlyAmount] = useState("");
  const [notes, setNotes] = useState("");

  const [rateKey, setRateKey] = useState<keyof typeof RATES | "custom_cdi">("cdi_100");
  const [cdiPercentage, setCdiPercentage] = useState("100");

  useEffect(() => {
    if (!editingGoal) return;
    setName(editingGoal.name);
    setIcon(editingGoal.icon);
    setColor(editingGoal.color);
    setType(editingGoal.type);
    setTargetAmount(editingGoal.targetAmount ? String(editingGoal.targetAmount).replace(".", ",") : "");
    setMonthlyAmount(editingGoal.monthlyAmount ? String(editingGoal.monthlyAmount).replace(".", ",") : "");
    setNotes(editingGoal.notes ?? "");

    if (editingGoal.targetDate) {
      const diff = new Date(editingGoal.targetDate).getTime() - Date.now();
      const rem = Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24 * 30.44)));
      setMonths(String(rem));
    }

    if (!editingGoal.isYielding || editingGoal.estimatedYield <= 0) {
      setRateKey("none");
    } else if (Math.abs(editingGoal.estimatedYield - RATES.poupanca) < 0.05) {
      setRateKey("poupanca");
    } else if (Math.abs(editingGoal.estimatedYield - RATES.cdi_100) < 0.05) {
      setRateKey("cdi_100");
    } else {
      setRateKey("custom_cdi");
      setCdiPercentage(String(Math.round((editingGoal.estimatedYield / RATES.cdi_100) * 100)));
    }
  }, [editingGoal]);

  const applyTemplate = (tpl: GoalTemplate) => {
    setName(tpl.name);
    setIcon(tpl.icon);
    setColor(tpl.color);
    setType(tpl.type);
    setMonths(String(tpl.defaultMonths));
    setRateKey("cdi_100");

    if (tpl.expenseMultiplier) {
      const est = estimateEmergencyFundTarget(transactions, tpl.expenseMultiplier);
      const val = est.targetAmount > 0 ? est.targetAmount : 15000;
      setTargetAmount(String(val).replace(".", ","));
      if (est.monthsSampled > 0) {
        showToast(
          `Calculado com sua média real de ${formatCurrency(est.monthlyAverage)}/mês × ${tpl.expenseMultiplier}m`,
          "info",
        );
      }
    } else if (tpl.defaultTarget) {
      setTargetAmount(String(tpl.defaultTarget).replace(".", ","));
    } else if (tpl.defaultMonthly) {
      setMonthlyAmount(String(tpl.defaultMonthly).replace(".", ","));
    }
  };

  /** Taxa mensal em percentual (ex.: 0.9 = 0,9% ao mês). */
  const monthlyRatePct = useMemo(() => {
    if (rateKey === "custom_cdi") {
      const pct = parseDecimalPtBr(cdiPercentage) || 0;
      return (pct / 100) * RATES.cdi_100;
    }
    if (rateKey === "none") return 0;
    if (rateKey === "poupanca") return RATES.poupanca;
    return RATES.cdi_100;
  }, [rateKey, cdiPercentage]);

  const fv = parseDecimalPtBr(targetAmount) || 0;
  const pmt = parseDecimalPtBr(monthlyAmount) || 0;
  const n = Math.max(1, parseInt(months, 10) || 1);
  const currentPv = editingGoal?.currentAmount ?? 0;

  const simulation = useMemo(() => {
    if (type === "target_value") {
      const simple = Math.max(0, fv - currentPv) / n;
      const compound = requiredMonthlyDeposit(currentPv, fv, monthlyRatePct, n);
      const saved = Math.max(0, (simple - compound) * n);
      return { simple, compound, saved, profit: 0 };
    } else {
      const simple = currentPv + pmt * n;
      const compound = futureValue(currentPv, pmt, monthlyRatePct, n);
      const profit = Math.max(0, compound - simple);
      return { simple, compound, profit, saved: 0 };
    }
  }, [type, fv, currentPv, n, pmt, monthlyRatePct]);

  const handleSave = async () => {
    if (!name.trim()) return Alert.alert("Campo Obrigatório", "Por favor, dê um nome para o seu sonho.");
    if (type === "target_value") {
      if (fv <= 0) return Alert.alert("Valor Inválido", "Quanto você deseja atingir com essa meta?");
      if (n <= 0) return Alert.alert("Prazo Inválido", "Em quantos meses você pretende chegar lá?");
    } else {
      if (pmt <= 0) return Alert.alert("Valor Inválido", "Quanto você pretende guardar todos os meses?");
      if (n <= 0) return Alert.alert("Prazo Inválido", "Defina um tempo para a simulação de futuro.");
    }
    if (rateKey === "custom_cdi" && (parseDecimalPtBr(cdiPercentage) || 0) <= 0) {
      return Alert.alert("Rendimento", "Informe a porcentagem do CDI ou escolha outra opção.");
    }

    const targetDateObj = new Date();
    targetDateObj.setMonth(targetDateObj.getMonth() + n);

    const payload = {
      name: name.trim(),
      type,
      targetAmount: type === "target_value" ? fv : undefined,
      monthlyAmount: type === "monthly_habit" ? pmt : undefined,
      targetDate: targetDateObj.toISOString(),
      icon,
      color,
      notes: notes.trim() || undefined,
      isYielding: rateKey !== "none",
      estimatedYield: monthlyRatePct,
    };

    if (editingGoal) {
      await updateGoal(editingGoal.id, payload);
      showToast("Meta atualizada!");
    } else {
      await addGoal(payload);
      showToast("Meta criada com sucesso!");
    }

    router.back();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          title: isEditing ? "Editar Meta" : "Nova Meta",
          headerTransparent: true,
          headerTintColor: colors.foreground,
        }}
      />

      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 60, paddingBottom: 60, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Modelos prontos (apenas na criação) */}
        {!isEditing && (
          <View style={{ marginBottom: 18 }}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground, marginBottom: 8 }]}>
              Modelos Rápidos
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {GOAL_TEMPLATES.map((tpl) => (
                <Pressable
                  key={tpl.id}
                  onPress={() => applyTemplate(tpl)}
                  style={({ pressed }) => [
                    styles.tplChip,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 16 }}>{tpl.icon}</Text>
                  <View>
                    <Text style={[styles.tplLabel, { color: colors.foreground }]}>{tpl.label}</Text>
                    {tpl.expenseMultiplier && emergencyEstimate.targetAmount > 0 ? (
                      <Text style={{ fontSize: 10, fontFamily: "Inter_600SemiBold", color: colors.income }}>
                        {formatCurrency(emergencyEstimate.targetAmount)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.section}>
          <View style={[styles.mainIcon, { backgroundColor: color + "15", borderColor: color }]}>
            <Text style={{ fontSize: 40 }}>{icon}</Text>
          </View>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Ex: Viagem, Reserva, Carro..."
            placeholderTextColor={colors.mutedForeground}
            style={[styles.nameInput, { color: colors.foreground, borderBottomColor: colors.border }]}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiList}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setIcon(e)} style={[styles.emojiBtn, icon === e && { backgroundColor: colors.muted }]}>
              <Text style={{ fontSize: 24 }}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.colorList}>
          {COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              style={[styles.colorBtn, { backgroundColor: c }, color === c && { borderWidth: 3, borderColor: colors.foreground }]}
            />
          ))}
        </View>

        <View style={[styles.typeToggle, { backgroundColor: colors.muted }]}>
          <Pressable onPress={() => setType("target_value")} style={[styles.typeBtn, type === "target_value" && { backgroundColor: colors.card }]}>
            <Text style={[styles.typeText, { color: type === "target_value" ? colors.foreground : colors.mutedForeground }]}>Valor Alvo</Text>
          </Pressable>
          <Pressable onPress={() => setType("monthly_habit")} style={[styles.typeBtn, type === "monthly_habit" && { backgroundColor: colors.card }]}>
            <Text style={[styles.typeText, { color: type === "monthly_habit" ? colors.foreground : colors.mutedForeground }]}>Hábito Mensal</Text>
          </Pressable>
        </View>

        <View style={styles.inputSection}>
          {type === "target_value" ? (
            <>
              <Field label="Quanto você quer atingir?">
                <TextInput
                  value={targetAmount}
                  onChangeText={setTargetAmount}
                  placeholder="0,00"
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="decimal-pad"
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                />
              </Field>
              <Field label="Em quantos meses?">
                <View style={styles.monthsRow}>
                  <TextInput
                    value={months}
                    onChangeText={setMonths}
                    keyboardType="number-pad"
                    style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  />
                  <Text style={{ color: colors.mutedForeground, marginLeft: 10, fontFamily: "Inter_500Medium" }}>meses</Text>
                </View>
                <View style={styles.presetsRow}>
                  {MONTH_PRESETS.map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setMonths(String(m))}
                      style={[
                        styles.presetPill,
                        {
                          backgroundColor: n === m ? colors.primary + "18" : colors.card,
                          borderColor: n === m ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: n === m ? colors.primary : colors.mutedForeground }}>
                        {m}m
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </Field>
            </>
          ) : (
            <>
              <Field label="Quanto vai guardar por mês?">
                <TextInput
                  value={monthlyAmount}
                  onChangeText={setMonthlyAmount}
                  placeholder="0,00"
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="decimal-pad"
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                />
              </Field>
              <Field label="Simular por quanto tempo?">
                <View style={styles.monthsRow}>
                  <TextInput
                    value={months}
                    onChangeText={setMonths}
                    keyboardType="number-pad"
                    style={[styles.input, { flex: 1, backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  />
                  <Text style={{ color: colors.mutedForeground, marginLeft: 10, fontFamily: "Inter_500Medium" }}>meses</Text>
                </View>
                <View style={styles.presetsRow}>
                  {MONTH_PRESETS.map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setMonths(String(m))}
                      style={[
                        styles.presetPill,
                        {
                          backgroundColor: n === m ? colors.primary + "18" : colors.card,
                          borderColor: n === m ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: n === m ? colors.primary : colors.mutedForeground }}>
                        {m}m
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </Field>
            </>
          )}
        </View>

        <Field label="Onde esse dinheiro vai render?">
          <View style={styles.ratesGrid}>
            {[
              { id: "none", label: "Sem juros", sub: "0%" },
              { id: "poupanca", label: "Poupança", sub: "0,5% a.m." },
              { id: "cdi_100", label: "100% CDI", sub: "0,9% a.m." },
              { id: "custom_cdi", label: "Custom CDI", sub: `${cdiPercentage}%` },
            ].map((r) => (
              <Pressable
                key={r.id}
                onPress={() => setRateKey(r.id as typeof rateKey)}
                style={[
                  styles.rateBtn,
                  { backgroundColor: colors.card, borderColor: rateKey === r.id ? colors.primary : colors.border },
                ]}
              >
                <Text style={[styles.rateLabel, { color: rateKey === r.id ? colors.primary : colors.foreground }]}>{r.label}</Text>
                <Text style={[styles.rateSub, { color: colors.mutedForeground }]}>{r.sub}</Text>
              </Pressable>
            ))}
          </View>

          {rateKey === "custom_cdi" && (
            <View style={[styles.customRateInput, { backgroundColor: colors.card, borderColor: colors.primary }]}>
              <Text style={[styles.customRateLabel, { color: colors.foreground }]}>Porcentagem do CDI:</Text>
              <View style={styles.customRateRow}>
                <TextInput
                  value={cdiPercentage}
                  onChangeText={setCdiPercentage}
                  keyboardType="decimal-pad"
                  style={[styles.input, { flex: 1, backgroundColor: colors.background, color: colors.foreground, borderColor: colors.border }]}
                />
                <Text style={[styles.customRateUnit, { color: colors.foreground }]}>%</Text>
              </View>
            </View>
          )}
        </Field>

        <View style={{ marginTop: 14, marginBottom: 20 }}>
          <Field label="Observações (opcional)">
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Ex: Caixinha Nubank com liquidez diária"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border, fontSize: 14 }]}
            />
          </Field>
        </View>

        {(fv > 0 || pmt > 0) && (
          <View style={[styles.simBox, { backgroundColor: colors.primary + "10", borderColor: colors.primary + "30" }]}>
            <View style={styles.simHeader}>
              <Feather name="zap" size={16} color={colors.primary} />
              <Text style={[styles.simTitle, { color: colors.primary }]}>Simulação Inteligente</Text>
            </View>
            {type === "target_value" ? (
              <>
                <Text style={[styles.simMain, { color: colors.foreground }]}>
                  Aporte sugerido: <Text style={{ fontFamily: "Inter_700Bold" }}>{formatCurrency(simulation.compound)}/mês</Text>
                </Text>
                <Text style={[styles.simDetail, { color: colors.mutedForeground }]}>
                  Sem rendimento: {formatCurrency(simulation.simple)}/mês
                </Text>
                {simulation.saved > 0 && (
                  <View style={styles.profitBadge}>
                    <Text style={styles.profitText}>Juros pagam {formatCurrency(simulation.saved)} para você</Text>
                  </View>
                )}
              </>
            ) : (
              <>
                <Text style={[styles.simMain, { color: colors.foreground }]}>
                  Total em {n} meses: <Text style={{ fontFamily: "Inter_700Bold" }}>{formatCurrency(simulation.compound)}</Text>
                </Text>
                <Text style={[styles.simDetail, { color: colors.mutedForeground }]}>
                  Seu esforço: {formatCurrency(simulation.simple)} · Juros ganhos: {formatCurrency(simulation.profit)}
                </Text>
              </>
            )}
          </View>
        )}

        <Pressable onPress={() => void handleSave()} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
          <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>
            {isEditing ? "Salvar Alterações" : "Confirmar e Criar"}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tplChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  tplLabel: { fontSize: 12, fontFamily: "Inter_700Bold" },
  section: { alignItems: "center", marginBottom: 18 },
  mainIcon: { width: 92, height: 92, borderRadius: 28, borderWidth: 2, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  nameInput: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center", width: "100%", borderBottomWidth: 1, paddingBottom: 6 },
  emojiList: { marginBottom: 14 },
  emojiBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginHorizontal: 4 },
  colorList: { flexDirection: "row", justifyContent: "center", gap: 10, marginBottom: 22 },
  colorBtn: { width: 30, height: 30, borderRadius: 15 },
  typeToggle: { flexDirection: "row", padding: 4, borderRadius: 12, marginBottom: 20 },
  typeBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: "center" },
  typeText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  inputSection: { gap: 16, marginBottom: 20 },
  field: { gap: 8 },
  fieldLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, fontFamily: "Inter_600SemiBold" },
  monthsRow: { flexDirection: "row", alignItems: "center" },
  presetsRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  presetPill: { flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  ratesGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  rateBtn: { flex: 1, minWidth: "45%", borderWidth: 1, borderRadius: 12, padding: 12 },
  rateLabel: { fontSize: 14, fontFamily: "Inter_700Bold" },
  rateSub: { fontSize: 11, marginTop: 2 },
  customRateInput: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 10, marginBottom: 10 },
  customRateLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  customRateRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  customRateUnit: { fontSize: 18, fontFamily: "Inter_700Bold" },
  simBox: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 24 },
  simHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  simTitle: { fontSize: 12, fontFamily: "Inter_700Bold", textTransform: "uppercase" },
  simMain: { fontSize: 16, marginBottom: 4 },
  simDetail: { fontSize: 12 },
  profitBadge: { backgroundColor: "#22C55E20", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: "flex-start", marginTop: 10 },
  profitText: { color: "#16A34A", fontSize: 11, fontFamily: "Inter_700Bold" },
  saveBtn: { paddingVertical: 16, borderRadius: 16, alignItems: "center" },
  saveBtnText: { fontSize: 16, fontFamily: "Inter_700Bold" },
});
