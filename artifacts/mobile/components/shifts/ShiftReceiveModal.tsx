import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { useAppData } from "@/contexts/AppDataContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, fromIsoDay, toIsoDay } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import type { PaymentMethod, Shift } from "@/lib/types";

import { styles } from "./styles";

export type ReceiveDetails = {
  accountId?: string;
  paymentMethod?: PaymentMethod;
  day: string;
  /** Em lote: lançar como uma única entrada no extrato (Pix único) ou uma por plantão. */
  singleTransaction: boolean;
};

type Props = {
  shifts: Shift[];
  onClose: () => void;
  onConfirm: (shifts: Shift[], details: ReceiveDetails) => Promise<void>;
};

const addDays = (day: string, n: number) => {
  const d = fromIsoDay(day);
  d.setDate(d.getDate() + n);
  return toIsoDay(d);
};

/** Ao marcar 1 ou mais plantões extras como recebidos: em que conta caiu, em que dia e se agrupa no extrato. */
export function ShiftReceiveModal({ shifts, onClose, onConfirm }: Props) {
  const colors = useColors();
  const { accounts } = useAppData();
  const { updateSettings } = useSettings();
  const { accountId, setAccountId, paymentMethod, setPaymentMethod } = useAccountChoice(true);
  const [day, setDay] = useState(() => toIsoDay(new Date()));
  const [singleTransaction, setSingleTransaction] = useState(true);
  const [saving, setSaving] = useState(false);

  const key = shifts.map((s) => s.id).join(",");
  useEffect(() => {
    if (shifts.length > 0) {
      setDay(toIsoDay(new Date()));
      setSingleTransaction(true);
    }
  }, [key]);

  if (shifts.length === 0) return null;

  const isBatch = shifts.length > 1;
  const first = shifts[0]!;
  const totalAmount = roundMoney(shifts.reduce((sum, s) => sum + (s.value || 0), 0));

  const today = toIsoDay(new Date());
  const chips = [
    { label: "Hoje", value: today },
    { label: "Ontem", value: addDays(today, -1) },
    ...(!isBatch && first.date !== today && first.date !== addDays(today, -1)
      ? [{ label: "Dia do plantão", value: first.date }]
      : []),
  ];

  const confirm = async () => {
    setSaving(true);
    try {
      if (accountId) await updateSettings({ lastAccountId: accountId });
      await onConfirm(shifts, { accountId, paymentMethod, day, singleTransaction });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBg}>
        <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              {isBatch ? `Receber ${shifts.length} plantões` : "Receber plantão"}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fechar">
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: 2 }}>
              <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 15 }}>
                {isBatch ? `${shifts.length} plantões extras selecionados` : first.name}
              </Text>
              <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                {isBatch
                  ? shifts.map((s) => formatDate(s.date)).slice(0, 4).join(" · ") +
                    (shifts.length > 4 ? ` +${shifts.length - 4}` : "")
                  : `Plantão de ${formatDate(first.date)}${first.location ? ` · ${first.location}` : ""}`}
              </Text>
              <Text style={{ color: colors.income, fontFamily: "Inter_700Bold", fontSize: 24, marginTop: 4 }}>
                {formatCurrency(totalAmount)}
              </Text>
            </View>

            {isBatch && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 13.5 }}>
                    Lançar como 1 entrada única
                  </Text>
                  <Text style={{ color: colors.mutedForeground, fontSize: 11.5 }}>
                    Ideal quando o hospital deposita tudo num único Pix
                  </Text>
                </View>
                <Switch
                  value={singleTransaction}
                  onValueChange={setSingleTransaction}
                  trackColor={{ false: colors.muted, true: colors.primary + "55" }}
                  thumbColor={singleTransaction ? colors.primary : "#777"}
                />
              </View>
            )}

            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 12, fontFamily: "Inter_600SemiBold" }}>
                Dia em que recebeu
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                }}
              >
                <Pressable onPress={() => setDay(addDays(day, -1))} hitSlop={8} accessibilityLabel="Dia anterior">
                  <Feather name="chevron-left" size={20} color={colors.foreground} />
                </Pressable>
                <Text style={{ color: colors.foreground, fontSize: 15, fontFamily: "Inter_600SemiBold" }}>
                  {formatDate(day)}
                </Text>
                <Pressable onPress={() => setDay(addDays(day, 1))} hitSlop={8} accessibilityLabel="Próximo dia">
                  <Feather name="chevron-right" size={20} color={colors.foreground} />
                </Pressable>
              </View>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {chips.map((c) => {
                  const active = c.value === day;
                  return (
                    <Pressable
                      key={c.label}
                      onPress={() => setDay(c.value)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primary + "22" : colors.card,
                      }}
                    >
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
            </View>

            <AccountMethodFields
              accountId={accountId}
              onAccountChange={setAccountId}
              paymentMethod={paymentMethod}
              onPaymentMethodChange={setPaymentMethod}
              hideCards
              accountLabel="Em qual conta você recebeu?"
            />
            {accounts.length === 0 && (
              <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>
                Você ainda não cadastrou contas. O valor entra no extrato sem conta.
              </Text>
            )}

            <Pressable
              onPress={confirm}
              disabled={saving}
              style={({ pressed }) => ({
                backgroundColor: colors.primary,
                borderRadius: 28,
                paddingVertical: 14,
                alignItems: "center",
                opacity: pressed || saving ? 0.8 : 1,
              })}
            >
              {saving ? (
                <ActivityIndicator color={colors.primaryForeground} />
              ) : (
                <Text style={{ color: colors.primaryForeground, fontFamily: "Inter_700Bold", fontSize: 16 }}>
                  {isBatch ? `Confirmar lote (${formatCurrency(totalAmount)})` : "Confirmar recebimento"}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
