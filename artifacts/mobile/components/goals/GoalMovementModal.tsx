import React, { useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { useAppData } from "@/contexts/AppDataContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, parseDecimalPtBr } from "@/lib/format";
import { showToast } from "@/lib/toast";
import type { Goal } from "@/lib/types";

type Props = {
  goal: Goal | null;
  mode: "deposit" | "withdraw";
  suggestedAmount?: number;
  onClose: () => void;
};

const QUICK_CHIPS = [50, 100, 250, 500];

/** Modal reutilizável para registrar Aporte ou Resgate em uma meta, com conta, meio e chips rápidos. */
export function GoalMovementModal({ goal, mode, suggestedAmount, onClose }: Props) {
  const colors = useColors();
  const { accounts, addGoalDeposit } = useAppData();
  const { updateSettings } = useSettings();
  const { accountId, setAccountId, paymentMethod, setPaymentMethod } = useAccountChoice(true);

  const [amountStr, setAmountStr] = useState("");
  const [notes, setNotes] = useState("");
  const [createTx, setCreateTx] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!goal) return;
    setAmountStr("");
    setNotes("");
    setCreateTx(true);
  }, [goal?.id, mode]);

  if (!goal) return null;

  const isWithdraw = mode === "withdraw";
  const accent = isWithdraw ? colors.expense : colors.primary;

  const applyChip = (val: number) => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setAmountStr(val.toFixed(2).replace(".", ","));
  };

  const handleConfirm = async () => {
    const amount = parseDecimalPtBr(amountStr);
    if (!(amount > 0)) {
      Alert.alert("Valor inválido", "Informe um valor maior que zero.");
      return;
    }
    if (isWithdraw && amount > goal.currentAmount + 0.005) {
      Alert.alert(
        "Saldo insuficiente na meta",
        `Esta meta possui ${formatCurrency(goal.currentAmount)} disponíveis para resgate.`,
      );
      return;
    }

    setSaving(true);
    try {
      await addGoalDeposit({
        goalId: goal.id,
        amount,
        type: isWithdraw ? "withdraw" : "deposit",
        date: new Date().toISOString(),
        notes: notes.trim() || undefined,
        createTransaction: createTx,
        accountId: createTx ? accountId : undefined,
        paymentMethod: createTx ? paymentMethod : undefined,
      });

      if (createTx && accountId) {
        await updateSettings({ lastAccountId: accountId, lastPaymentMethod: paymentMethod });
      }
      if (Platform.OS !== "web") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      showToast(
        isWithdraw
          ? `Resgate de ${formatCurrency(amount)} registrado!`
          : `Aporte de ${formatCurrency(amount)} salvo em ${goal.name}!`,
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={Boolean(goal)} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.header}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View style={[styles.iconBox, { backgroundColor: accent + "18" }]}>
                <Feather
                  name={isWithdraw ? "arrow-up-right" : "arrow-down-left"}
                  size={18}
                  color={accent}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.foreground }]}>
                  {isWithdraw ? "Resgatar da Meta" : "Novo Aporte"}
                </Text>
                <Text style={[styles.subtitle, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {goal.icon} {goal.name} · Saldo: {formatCurrency(goal.currentAmount)}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 16 }}>
            <TextInput
              autoFocus
              value={amountStr}
              onChangeText={setAmountStr}
              placeholder="0,00"
              placeholderTextColor={colors.mutedForeground}
              keyboardType="decimal-pad"
              style={[styles.amountInput, { color: colors.foreground, borderBottomColor: accent }]}
            />

            {/* Chips de valores rápidos */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {!isWithdraw && suggestedAmount != null && suggestedAmount > 0 && (
                <Pressable
                  onPress={() => applyChip(suggestedAmount)}
                  style={[styles.chip, { backgroundColor: colors.primary + "18", borderColor: colors.primary }]}
                >
                  <Text style={[styles.chipText, { color: colors.primary }]}>
                    Sugerido · {formatCurrency(suggestedAmount)}
                  </Text>
                </Pressable>
              )}
              {isWithdraw && goal.currentAmount > 0 && (
                <Pressable
                  onPress={() => applyChip(goal.currentAmount)}
                  style={[styles.chip, { backgroundColor: colors.expense + "18", borderColor: colors.expense }]}
                >
                  <Text style={[styles.chipText, { color: colors.expense }]}>
                    Tudo · {formatCurrency(goal.currentAmount)}
                  </Text>
                </Pressable>
              )}
              {QUICK_CHIPS.map((v) => (
                <Pressable
                  key={v}
                  onPress={() => applyChip(v)}
                  style={[styles.chip, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Text style={[styles.chipText, { color: colors.foreground }]}>
                    {formatCurrency(v)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={{ gap: 6 }}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                Observação (opcional)
              </Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder={isWithdraw ? "Ex: Pagamento passagem" : "Ex: Sobra do mês, extra..."}
                placeholderTextColor={colors.mutedForeground}
                style={[styles.notesInput, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
              />
            </View>

            <Pressable onPress={() => setCreateTx((v) => !v)} style={styles.txToggle}>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: accent,
                    backgroundColor: createTx ? accent : "transparent",
                  },
                ]}
              >
                {createTx && <Feather name="check" size={12} color="#fff" />}
              </View>
              <Text style={[styles.txLabel, { color: colors.foreground }]}>
                {isWithdraw
                  ? "Lançar entrada no extrato principal"
                  : "Debitar do meu extrato principal"}
              </Text>
            </Pressable>

            {createTx && accounts.length > 0 && (
              <AccountMethodFields
                accountId={accountId}
                onAccountChange={setAccountId}
                paymentMethod={paymentMethod}
                onPaymentMethodChange={setPaymentMethod}
                hideCards
              />
            )}

            <Pressable
              disabled={saving}
              onPress={() => void handleConfirm()}
              style={({ pressed }) => [
                styles.confirmBtn,
                { backgroundColor: accent, opacity: pressed || saving ? 0.75 : 1 },
              ]}
            >
              <Text style={[styles.confirmText, { color: "#fff" }]}>
                {saving
                  ? "Salvando..."
                  : isWithdraw
                    ? "Confirmar Resgate"
                    : "Confirmar Aporte"}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, maxHeight: "90%" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  iconBox: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 18, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 2 },
  amountInput: {
    fontSize: 36,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    paddingVertical: 12,
    borderBottomWidth: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  fieldLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  notesInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  txToggle: { flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  txLabel: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  confirmBtn: { paddingVertical: 15, borderRadius: 16, alignItems: "center", marginTop: 4 },
  confirmText: { fontSize: 15, fontFamily: "Inter_700Bold" },
});
