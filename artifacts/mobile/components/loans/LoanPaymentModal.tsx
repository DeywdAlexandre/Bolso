import React from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { useColors } from "@/hooks/useColors";
import { formatCurrency } from "@/lib/format";
import type { LoanDirection, PaymentMethod } from "@/lib/types";

type Props = {
  visible: boolean;
  direction: LoanDirection;
  currentMonthInterest: number;
  totalRemaining?: number;
  payAmount: string;
  onChangePayAmount: (val: string) => void;
  addToExtrat: boolean;
  onChangeAddToExtrat: (val: boolean) => void;
  accountId: string | undefined;
  onAccountChange: (id: string | undefined) => void;
  paymentMethod: PaymentMethod | undefined;
  onPaymentMethodChange: (method: PaymentMethod | undefined) => void;
  saving: boolean;
  readingReceipt?: boolean;
  onScanReceipt?: () => void;
  onClose: () => void;
  onConfirm: () => void;
};

export function LoanPaymentModal({
  visible,
  direction,
  currentMonthInterest,
  totalRemaining,
  payAmount,
  onChangePayAmount,
  addToExtrat,
  onChangeAddToExtrat,
  accountId,
  onAccountChange,
  paymentMethod,
  onPaymentMethodChange,
  saving,
  readingReceipt,
  onScanReceipt,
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

          <ScrollView style={{ maxHeight: 540 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.modalForm}>
              {onScanReceipt && (
                <Pressable
                  onPress={onScanReceipt}
                  disabled={readingReceipt}
                  style={({ pressed }) => [
                    styles.scanBtn,
                    {
                      backgroundColor: colors.primary + "15",
                      borderColor: colors.primary + "40",
                      opacity: pressed || readingReceipt ? 0.65 : 1,
                    },
                  ]}
                >
                  {readingReceipt ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Feather name="camera" size={16} color={colors.primary} />
                  )}
                  <Text style={[styles.scanBtnText, { color: colors.primary }]}>
                    {readingReceipt ? "Lendo comprovante Pix..." : "Ler comprovante Pix (foto / PDF)"}
                  </Text>
                </Pressable>
              )}

              <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Valor Recebido/Pago</Text>
                {(currentMonthInterest > 0 || (totalRemaining && totalRemaining > 0)) && (
                  <View style={styles.quickRow}>
                    {currentMonthInterest > 0 && (
                      <Pressable
                        onPress={() => onChangePayAmount(currentMonthInterest.toFixed(2).replace(".", ","))}
                        style={[styles.quickPayBtn, { backgroundColor: colors.accent + "18" }]}
                      >
                        <Text style={[styles.quickPayText, { color: colors.accent }]}>
                          Só Juros ({formatCurrency(currentMonthInterest)})
                        </Text>
                      </Pressable>
                    )}
                    {totalRemaining && totalRemaining > 0.01 ? (
                      <Pressable
                        onPress={() => onChangePayAmount(totalRemaining.toFixed(2).replace(".", ","))}
                        style={[styles.quickPayBtn, { backgroundColor: colors.income + "18" }]}
                      >
                        <Text style={[styles.quickPayText, { color: colors.income }]}>
                          Quitar tudo ({formatCurrency(totalRemaining)})
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                )}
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
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  modalForm: { gap: 18 },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  scanBtnText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  inputGroup: { gap: 8 },
  quickRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  quickPayBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  quickPayText: { fontSize: 11.5, fontFamily: "Inter_700Bold" },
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
