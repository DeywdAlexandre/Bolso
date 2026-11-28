import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { useColors } from "@/hooks/useColors";
import { formatCurrency } from "@/lib/format";
import type { LoanDirection, PaymentMethod } from "@/lib/types";

type Props = {
  visible: boolean;
  direction: LoanDirection;
  currentMonthInterest: number;
  payAmount: string;
  onChangePayAmount: (val: string) => void;
  addToExtrat: boolean;
  onChangeAddToExtrat: (val: boolean) => void;
  accountId: string | undefined;
  onAccountChange: (id: string | undefined) => void;
  paymentMethod: PaymentMethod | undefined;
  onPaymentMethodChange: (method: PaymentMethod | undefined) => void;
  saving: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function LoanPaymentModal({
  visible,
  direction,
  currentMonthInterest,
  payAmount,
  onChangePayAmount,
  addToExtrat,
  onChangeAddToExtrat,
  accountId,
  onAccountChange,
  paymentMethod,
  onPaymentMethodChange,
  saving,
  onClose,
  onConfirm,
}: Props) {
  const colors = useColors();

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Registrar Valor</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 520 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.modalForm}>
              <View style={styles.inputGroup}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Valor Recebido/Pago</Text>
                  {currentMonthInterest > 0 && (
                    <Pressable
                      onPress={() => onChangePayAmount(currentMonthInterest.toFixed(2).replace(".", ","))}
                      style={[styles.quickPayBtn, { backgroundColor: colors.accent + "15" }]}
                    >
                      <Text style={[styles.quickPayText, { color: colors.accent }]}>
                        Apenas Juros ({formatCurrency(currentMonthInterest)})
                      </Text>
                    </Pressable>
                  )}
                </View>
                <TextInput
                  autoFocus
                  keyboardType="numeric"
                  placeholder="0,00"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.modalInput, { color: colors.foreground, borderColor: colors.border }]}
                  value={payAmount}
                  onChangeText={onChangePayAmount}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.switchLabel, { color: colors.foreground }]}>Lançar no extrato principal?</Text>
                  <Text style={[styles.switchSub, { color: colors.mutedForeground }]}>Afeta seu saldo geral do dia</Text>
                </View>
                <Switch value={addToExtrat} onValueChange={onChangeAddToExtrat} trackColor={{ true: colors.primary }} />
              </View>

              {addToExtrat && (
                <AccountMethodFields
                  accountId={accountId}
                  onAccountChange={onAccountChange}
                  paymentMethod={paymentMethod}
                  onPaymentMethodChange={onPaymentMethodChange}
                  hideCards
                  accountLabel={direction === "lend" ? "Em qual conta você recebeu?" : "De qual conta saiu?"}
                />
              )}

              <Pressable
                onPress={onConfirm}
                disabled={saving}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[styles.confirmBtnText, { color: colors.primaryForeground }]}>
                  {saving ? "Processando..." : "Confirmar Registro"}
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
  modalOverlay: { flex: 1, backgroundColor: "#00000080", justifyContent: "flex-end" },
  modalContent: { borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, paddingBottom: 40 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 24 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  modalForm: { gap: 20 },
  inputGroup: { gap: 8 },
  quickPayBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  quickPayText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  label: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  modalInput: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 20,
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  switchLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  switchSub: { fontSize: 12, fontFamily: "Inter_500Medium" },
  confirmBtn: { height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  confirmBtnText: { fontSize: 16, fontFamily: "Inter_700Bold" },
});
