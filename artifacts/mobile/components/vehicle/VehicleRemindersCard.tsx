import React, { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";

import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, parseDecimalPtBr, toIsoDay } from "@/lib/format";
import { parseDateString } from "@/lib/invoiceImport";
import type { VehicleExpenseCategory, VehicleReminder, VehicleReminderKind } from "@/lib/types";
import {
  completionPatch,
  REMINDER_KINDS,
  reminderLabel,
  reminderStatus,
  sortReminders,
} from "@/lib/vehicleReminders";
import { formatKm } from "@/lib/vehicleStats";

export type ReminderExpensePreset = {
  description: string;
  amount?: number;
  category: VehicleExpenseCategory;
  odometer?: number;
};

function kindToExpenseCategory(kind: VehicleReminderKind): VehicleExpenseCategory {
  switch (kind) {
    case "ipva":
    case "licenciamento":
      return "documentacao";
    case "seguro":
      return "seguro";
    case "pneus":
      return "pneus";
    case "revisao":
    case "freios":
    case "filtros":
    case "correia":
    case "bateria":
      return "manutencao";
    default:
      return "outro";
  }
}

type Props = {
  vehicleId: string;
  currentOdometer?: number | null;
  onCompleteWithExpense?: (preset: ReminderExpensePreset) => void;
};

/** Manutenções e vencimentos do veículo (data, km ou ambos): lista, edição, conclusão e cadastro. */
export function VehicleRemindersCard({ vehicleId, currentOdometer, onCompleteWithExpense }: Props) {
  const colors = useColors();
  const { vehicleReminders, addVehicleReminder, updateVehicleReminder, removeVehicleReminder } = useAppData();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleReminder | null>(null);
  const [kind, setKind] = useState<VehicleReminderKind>("revisao");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [yearly, setYearly] = useState(false);
  const [dueKmStr, setDueKmStr] = useState("");
  const [repeatKmStr, setRepeatKmStr] = useState("");
  const [estCostStr, setEstCostStr] = useState("");

  const today = toIsoDay(new Date());
  const list = useMemo(
    () => sortReminders(vehicleReminders.filter((r) => r.vehicleId === vehicleId), today, currentOdometer),
    [vehicleReminders, vehicleId, today, currentOdometer],
  );

  const openNew = () => {
    setEditing(null);
    setKind("revisao");
    setTitle("");
    setDue("");
    setYearly(true);
    setDueKmStr(currentOdometer != null ? String(currentOdometer + 10000) : "");
    setRepeatKmStr("10000");
    setEstCostStr("");
    setOpen(true);
  };

  const openEdit = (r: VehicleReminder) => {
    setEditing(r);
    setKind(r.kind);
    setTitle(r.title);
    setDue(r.dueDate ? formatDate(r.dueDate) : "");
    setYearly(!!r.repeatsYearly);
    setDueKmStr(r.dueKm != null ? String(r.dueKm) : "");
    setRepeatKmStr(r.repeatEveryKm != null ? String(r.repeatEveryKm) : "");
    setEstCostStr(r.estimatedCost ? String(r.estimatedCost).replace(".", ",") : "");
    setOpen(true);
  };

  const pickKind = (k: VehicleReminderKind) => {
    setKind(k);
    const meta = REMINDER_KINDS.find((x) => x.kind === k);
    setYearly(meta?.yearly ?? false);
    if (!editing && meta?.defaultKmInterval) {
      setRepeatKmStr(String(meta.defaultKmInterval));
      if (currentOdometer != null) {
        setDueKmStr(String(currentOdometer + meta.defaultKmInterval));
      }
    } else if (!editing && !meta?.defaultKmInterval) {
      setRepeatKmStr("");
      setDueKmStr("");
    }
  };

  const save = async () => {
    const dueDate = due.trim() ? parseDateString(due) : null;
    if (due.trim() && !dueDate) {
      Alert.alert("Data inválida", "Informe a data no formato DD/MM/AAAA, por exemplo 15/03/2027.");
      return;
    }
    const dueKmNum = parseInt(dueKmStr.replace(/\D/g, ""), 10);
    const dueKm = isFinite(dueKmNum) && dueKmNum > 0 ? dueKmNum : undefined;

    if (!dueDate && !dueKm) {
      Alert.alert("Gatilho necessário", "Informe uma data de vencimento, uma quilometragem alvo, ou ambos.");
      return;
    }

    const repeatKmNum = parseInt(repeatKmStr.replace(/\D/g, ""), 10);
    const repeatEveryKm = dueKm && isFinite(repeatKmNum) && repeatKmNum > 0 ? repeatKmNum : undefined;

    const estCost = parseDecimalPtBr(estCostStr);
    const estimatedCost = estCost > 0 ? estCost : undefined;

    const label = REMINDER_KINDS.find((x) => x.kind === kind)?.label ?? "Lembrete";
    const payload = {
      kind,
      title: title.trim() || label,
      dueDate: dueDate ?? undefined,
      dueKm,
      repeatsYearly: dueDate ? yearly : false,
      repeatEveryKm,
      estimatedCost,
    };

    if (editing) {
      await updateVehicleReminder(editing.id, payload);
    } else {
      await addVehicleReminder({ vehicleId, ...payload });
    }
    setOpen(false);
    setEditing(null);
  };

  const handleComplete = (r: VehicleReminder) => {
    const finishOnly = () => void updateVehicleReminder(r.id, completionPatch(r, new Date(), currentOdometer));

    if (!onCompleteWithExpense) {
      finishOnly();
      return;
    }

    const finishAndLog = () => {
      finishOnly();
      onCompleteWithExpense({
        description: r.title,
        amount: r.estimatedCost,
        category: kindToExpenseCategory(r.kind),
        odometer: currentOdometer ?? undefined,
      });
    };

    if (Platform.OS === "web") {
      if (window.confirm(`Concluir "${r.title}" e registrar o gasto no histórico?`)) {
        finishAndLog();
      } else {
        finishOnly();
      }
      return;
    }

    Alert.alert("Concluir manutenção", `Deseja também registrar o gasto de "${r.title}"?`, [
      { text: "Só concluir", onPress: finishOnly },
      { text: "Concluir e lançar gasto", onPress: finishAndLog },
      ...(Platform.OS === "ios" ? [{ text: "Cancelar", style: "cancel" as const }] : []),
    ], { cancelable: true });
  };

  const confirmDelete = (id: string, name: string) =>
    Alert.alert("Excluir lembrete", `Excluir "${name}"?`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => void removeVehicleReminder(id) },
    ]);

  const input = { borderColor: colors.border, backgroundColor: colors.card, color: colors.foreground };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.foreground }]}>Manutenções & Vencimentos</Text>
        <Pressable
          onPress={openNew}
          hitSlop={8}
          style={[styles.add, { backgroundColor: colors.primary + "18" }]}
        >
          <Feather name="plus" size={14} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>Novo</Text>
        </Pressable>
      </View>

      {list.length === 0 ? (
        <Text style={[styles.empty, { color: colors.mutedForeground }]}>
          Cadastre IPVA, seguro, revisão, pneus, freios ou filtros por data e/ou quilometragem.
        </Text>
      ) : (
        list.map((r) => {
          const status = reminderStatus(r, today, currentOdometer);
          const color =
            status.state === "overdue"
              ? colors.destructive
              : status.state === "soon"
                ? colors.accent
                : colors.mutedForeground;
          const icon = (REMINDER_KINDS.find((x) => x.kind === r.kind)?.icon ?? "bell") as keyof typeof Feather.glyphMap;
          const metaParts: string[] = [];
          if (r.dueDate) metaParts.push(formatDate(r.dueDate));
          if (r.dueKm != null) metaParts.push(`${formatKm(r.dueKm)} km`);
          if (r.estimatedCost) metaParts.push(`~${formatCurrency(r.estimatedCost)}`);

          return (
            <Pressable
              key={r.id}
              onPress={() => openEdit(r)}
              style={({ pressed }) => [
                styles.row,
                {
                  borderTopColor: colors.border,
                  opacity: status.state === "done" ? 0.55 : pressed ? 0.8 : 1,
                },
              ]}
            >
              <Feather name={icon} size={18} color={color} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontFamily: "Inter_600SemiBold" }} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text style={{ color, fontSize: 12, fontFamily: "Inter_500Medium" }}>
                  {reminderLabel(status, r)}
                  {r.repeatsYearly || r.repeatEveryKm ? " · recorrente" : ""}
                </Text>
                {metaParts.length > 0 && (
                  <Text style={{ color: colors.mutedForeground, fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 1 }}>
                    {metaParts.join(" · ")}
                  </Text>
                )}
              </View>
              {status.state !== "done" && (
                <Pressable
                  onPress={() => handleComplete(r)}
                  hitSlop={10}
                  accessibilityLabel={`Concluir ${r.title}`}
                >
                  <Feather name="check-circle" size={20} color={colors.income} />
                </Pressable>
              )}
              <Pressable
                onPress={() => confirmDelete(r.id, r.title)}
                hitSlop={10}
                accessibilityLabel={`Excluir ${r.title}`}
              >
                <Feather name="trash-2" size={17} color={colors.destructive} />
              </Pressable>
            </Pressable>
          );
        })
      )}

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modal, { backgroundColor: colors.background }]}>
            <View style={styles.head}>
              <Text style={[styles.title, { color: colors.foreground, fontSize: 18 }]}>
                {editing ? "Editar manutenção" : "Nova manutenção / vencimento"}
              </Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={12}>
                <Feather name="x" size={22} color={colors.foreground} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
              <View style={styles.chips}>
                {REMINDER_KINDS.map((k) => {
                  const active = k.kind === kind;
                  return (
                    <Pressable
                      key={k.kind}
                      onPress={() => pickKind(k.kind)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? colors.primary : colors.border,
                          backgroundColor: active ? colors.primary + "22" : colors.card,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: "Inter_600SemiBold",
                          color: active ? colors.primary : colors.mutedForeground,
                        }}
                      >
                        {k.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={`Título (padrão: ${REMINDER_KINDS.find((x) => x.kind === kind)?.label})`}
                placeholderTextColor={colors.mutedForeground}
                style={[styles.input, input]}
              />

              <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
                Defina por data, por quilometragem, ou os dois (avisa o que chegar primeiro).
              </Text>

              <TextInput
                value={due}
                onChangeText={setDue}
                placeholder="Vencimento por data (DD/MM/AAAA — opcional)"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numbers-and-punctuation"
                style={[styles.input, input]}
              />

              {due.trim().length > 0 && (
                <View style={styles.switchRow}>
                  <Text style={{ color: colors.foreground, fontSize: 13, fontFamily: "Inter_500Medium" }}>
                    Repetir data todo ano
                  </Text>
                  <Switch value={yearly} onValueChange={setYearly} />
                </View>
              )}

              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.fieldSub, { color: colors.mutedForeground }]}>
                    Alvo em km {currentOdometer != null ? `(atual: ${formatKm(currentOdometer)})` : ""}
                  </Text>
                  <TextInput
                    value={dueKmStr}
                    onChangeText={(t) => setDueKmStr(t.replace(/\D/g, ""))}
                    placeholder="Ex: 50000"
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType="number-pad"
                    style={[styles.input, input]}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.fieldSub, { color: colors.mutedForeground }]}>Repetir a cada (km)</Text>
                  <TextInput
                    value={repeatKmStr}
                    onChangeText={(t) => setRepeatKmStr(t.replace(/\D/g, ""))}
                    placeholder="Ex: 10000"
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType="number-pad"
                    style={[styles.input, input]}
                  />
                </View>
              </View>

              {currentOdometer != null && (
                <View style={styles.quickKmRow}>
                  {[5000, 10000, 20000].map((step) => (
                    <Pressable
                      key={step}
                      onPress={() => {
                        setDueKmStr(String(currentOdometer + step));
                        setRepeatKmStr(String(step));
                      }}
                      style={[styles.quickKmChip, { backgroundColor: colors.muted }]}
                    >
                      <Text style={{ color: colors.foreground, fontSize: 11, fontFamily: "Inter_600SemiBold" }}>
                        +{formatKm(step)} km
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              <TextInput
                value={estCostStr}
                onChangeText={setEstCostStr}
                placeholder="Valor estimado R$ (opcional)"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="decimal-pad"
                style={[styles.input, input]}
              />

              <Pressable onPress={save} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.primaryForeground, fontSize: 15, fontFamily: "Inter_700Bold" }}>
                  {editing ? "Salvar alterações" : "Salvar"}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 14, fontFamily: "Inter_700Bold" },
  add: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  empty: { fontSize: 12, fontFamily: "Inter_500Medium", lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, borderTopWidth: 1 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modal: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "88%", gap: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, fontFamily: "Inter_500Medium" },
  sectionHint: { fontSize: 11, fontFamily: "Inter_400Regular" },
  fieldSub: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 2 },
  quickKmRow: { flexDirection: "row", gap: 8 },
  quickKmChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  saveBtn: { paddingVertical: 14, borderRadius: 14, alignItems: "center", marginTop: 4 },
});
