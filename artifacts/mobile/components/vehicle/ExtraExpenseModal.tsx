import React, { useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";

import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { useAppData } from "@/contexts/AppDataContext";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { useColors } from "@/hooks/useColors";
import { formatDate, parseDecimalPtBr, todayIso } from "@/lib/format";
import type { VehicleExpense, VehicleExpenseCategory } from "@/lib/types";
import { formatKm } from "@/lib/vehicleStats";

export const VEHICLE_EXPENSE_CATEGORIES: {
  key: VehicleExpenseCategory;
  label: string;
  icon: keyof typeof Feather.glyphMap;
}[] = [
  { key: "manutencao", label: "Manutenção", icon: "tool" },
  { key: "lavagem", label: "Lava-jato", icon: "droplet" },
  { key: "pneus", label: "Pneus", icon: "disc" },
  { key: "documentacao", label: "IPVA / Docs", icon: "file-text" },
  { key: "seguro", label: "Seguro", icon: "shield" },
  { key: "pedagio", label: "Pedágio / Estac.", icon: "map-pin" },
  { key: "acessorios", label: "Acessórios", icon: "package" },
  { key: "outro", label: "Outro", icon: "tag" },
];

export type ExtraExpensePreset = {
  description?: string;
  amount?: number;
  category?: VehicleExpenseCategory;
  odometer?: number;
};

interface ExtraExpenseModalProps {
  visible: boolean;
  onClose: () => void;
  vehicleId: string;
  lastOdometer?: number | null;
  editing?: VehicleExpense | null;
  preset?: ExtraExpensePreset | null;
}

export function ExtraExpenseModal({
  visible,
  onClose,
  vehicleId,
  lastOdometer,
  editing,
  preset,
}: ExtraExpenseModalProps) {
  const colors = useColors();
  const { addVehicleExpense, updateVehicleExpense, transactions } = useAppData();

  const [category, setCategory] = useState<VehicleExpenseCategory>("manutencao");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [odo, setOdo] = useState("");
  const [date, setDate] = useState(todayIso());
  const [createTx, setCreateTx] = useState(true);
  const [loading, setLoading] = useState(false);

  const linkedTx = editing?.transactionId
    ? transactions.find((t) => t.id === editing.transactionId)
    : undefined;
  const { accountId, setAccountId, paymentMethod, setPaymentMethod } = useAccountChoice(
    false,
    linkedTx?.accountId,
    linkedTx?.paymentMethod,
  );

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setCategory(editing.category ?? "outro");
      setDesc(editing.description);
      setAmount(editing.amount ? String(editing.amount).replace(".", ",") : "");
      setOdo(editing.odometer != null ? String(editing.odometer) : "");
      setDate(editing.date);
      setCreateTx(!!editing.transactionId);
      setAccountId(linkedTx?.accountId);
      setPaymentMethod(linkedTx?.paymentMethod);
    } else if (preset) {
      setCategory(preset.category ?? "manutencao");
      setDesc(preset.description ?? "");
      setAmount(preset.amount ? String(preset.amount).replace(".", ",") : "");
      setOdo(preset.odometer != null ? String(preset.odometer) : "");
      setDate(todayIso());
      setCreateTx(true);
    } else {
      setCategory("manutencao");
      setDesc("");
      setAmount("");
      setOdo("");
      setDate(todayIso());
      setCreateTx(true);
    }
  }, [visible, editing, preset]);

  const shiftDate = (days: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    setDate(d.toISOString());
  };

  const handleSave = async () => {
    const parsedAmount = parseDecimalPtBr(amount);
    const trimmed = desc.trim();
    if (!trimmed || parsedAmount <= 0) {
      Alert.alert("Confira os campos", "Preencha a descrição e um valor maior que zero.");
      return;
    }
    const parsedOdo = parseInt(odo.replace(/\D/g, ""), 10);
    const odometer = isFinite(parsedOdo) && parsedOdo > 0 ? parsedOdo : undefined;

    setLoading(true);
    try {
      const payload = {
        vehicleId,
        category,
        description: trimmed,
        amount: parsedAmount,
        date,
        odometer,
      };
      const opts = {
        createTransaction: createTx,
        accountId,
        paymentMethod,
      };
      if (editing) {
        await updateVehicleExpense(editing.id, payload, opts);
      } else {
        await addVehicleExpense(payload, opts);
      }
      onClose();
    } catch {
      Alert.alert("Erro ao salvar", "Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <View style={styles.head}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              {editing ? "Editar gasto do veículo" : "Novo gasto do veículo"}
            </Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={22} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
            <View style={styles.chips}>
              {VEHICLE_EXPENSE_CATEGORIES.map((c) => {
                const active = c.key === category;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[
                      styles.chip,
                      {
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primary + "22" : colors.card,
                      },
                    ]}
                  >
                    <Feather name={c.icon} size={12} color={active ? colors.primary : colors.mutedForeground} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: "Inter_600SemiBold",
                        color: active ? colors.primary : colors.mutedForeground,
                      }}
                    >
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Descrição</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                value={desc}
                onChangeText={setDesc}
                placeholder="Ex: Alinhamento, Lava-jato, IPVA"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>

            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Valor (R$)</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  placeholder="0,00"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>
                  KM {lastOdometer != null ? `(últ. ${formatKm(lastOdometer)})` : "(opcional)"}
                </Text>
                <TextInput
                  style={[styles.input, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]}
                  value={odo}
                  onChangeText={(t) => setOdo(t.replace(/\D/g, ""))}
                  keyboardType="number-pad"
                  placeholder="Km atual"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            </View>

            <View>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Data</Text>
              <View style={[styles.dateRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Pressable onPress={() => shiftDate(-1)} hitSlop={8} style={styles.dateBtn}>
                  <Feather name="chevron-left" size={18} color={colors.foreground} />
                </Pressable>
                <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>
                  {formatDate(date)}
                </Text>
                <Pressable onPress={() => shiftDate(1)} hitSlop={8} style={styles.dateBtn}>
                  <Feather name="chevron-right" size={18} color={colors.foreground} />
                </Pressable>
              </View>
            </View>

            <View style={[styles.switchRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.foreground, fontSize: 14, fontFamily: "Inter_600SemiBold" }}>
                  Lançar no extrato
                </Text>
                <Text style={{ color: colors.mutedForeground, fontSize: 11, fontFamily: "Inter_400Regular" }}>
                  Cria/atualiza despesa na categoria Transporte
                </Text>
              </View>
              <Switch value={createTx} onValueChange={setCreateTx} />
            </View>

            {createTx && (
              <AccountMethodFields
                accountId={accountId}
                onAccountChange={setAccountId}
                paymentMethod={paymentMethod}
                onPaymentMethodChange={setPaymentMethod}
              />
            )}

            <View style={styles.modalButtons}>
              <Pressable onPress={onClose} style={[styles.btn, { backgroundColor: colors.muted }]}>
                <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold" }}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                disabled={loading}
                style={[styles.btn, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
              >
                <Text style={{ color: colors.primaryForeground, fontFamily: "Inter_700Bold" }}>
                  {loading ? "Salvando..." : editing ? "Atualizar" : "Salvar"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    maxHeight: "90%",
    gap: 12,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  dateBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
