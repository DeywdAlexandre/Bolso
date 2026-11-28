import React, { useEffect, useMemo, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatDate, toIsoDay } from "@/lib/format";
import { formatHours, parseHours } from "@/lib/shifts";
import { summarizeShiftSwaps } from "@/lib/shiftSwaps";
import type { ShiftSwap, ShiftSwapDirection } from "@/lib/types";

export type SwapPreset = {
  shiftName: string;
  originalDate: string;
  hours: number;
};

type Props = {
  swaps: ShiftSwap[];
  presetSwap?: SwapPreset | null;
  onClearPreset?: () => void;
  onAdd: (input: Omit<ShiftSwap, "id" | "status" | "createdAt" | "updatedAt">) => Promise<ShiftSwap>;
  onToggleSettle: (id: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
};

export function ShiftSwapsSection({ swaps, presetSwap, onClearPreset, onAdd, onToggleSettle, onRemove }: Props) {
  const colors = useColors();
  const [modalOpen, setModalOpen] = useState(false);
  const [direction, setDirection] = useState<ShiftSwapDirection>("owed_to_me");
  const [colleagueName, setColleagueName] = useState("");
  const [shiftName, setShiftName] = useState("");
  const [originalDate, setOriginalDate] = useState(toIsoDay(new Date()));
  const [hours, setHours] = useState("12");
  const [notes, setNotes] = useState("");
  const [showSettled, setShowSettled] = useState(false);

  useEffect(() => {
    if (!presetSwap) return;
    setShiftName(presetSwap.shiftName);
    setOriginalDate(presetSwap.originalDate);
    setHours(String(presetSwap.hours));
    setDirection("owed_to_me");
    setModalOpen(true);
    onClearPreset?.();
  }, [presetSwap, onClearPreset]);

  const summary = useMemo(() => summarizeShiftSwaps(swaps), [swaps]);

  const handleCreate = async () => {
    const colleague = colleagueName.trim();
    const shift = shiftName.trim() || "Plantão";
    const h = parseHours(hours);
    if (!colleague) {
      Alert.alert("Confira os dados", "Informe o nome do colega.");
      return;
    }
    if (!(h > 0)) {
      Alert.alert("Confira os dados", "Informe uma carga horária válida (ex.: 12).");
      return;
    }
    const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(originalDate.trim())
      ? originalDate.trim()
      : toIsoDay(new Date());

    await onAdd({
      colleagueName: colleague,
      direction,
      shiftName: shift,
      originalDate: isoDate,
      hours: h,
      notes: notes.trim() || undefined,
    });

    setColleagueName("");
    setShiftName("");
    setHours("12");
    setNotes("");
    setModalOpen(false);
  };

  const confirmDelete = (sw: ShiftSwap) => {
    const msg = `Excluir a permuta com ${sw.colleagueName}?`;
    if (Platform.OS === "web") {
      if (window.confirm(msg)) void onRemove(sw.id);
    } else {
      Alert.alert("Excluir Permuta", msg, [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: () => void onRemove(sw.id) },
      ]);
    }
  };

  const renderSwapCard = (sw: ShiftSwap) => {
    const isOwedToMe = sw.direction === "owed_to_me";
    const accent = isOwedToMe ? colors.income : colors.expense;
    const isSettled = sw.status === "settled";
    return (
      <View
        key={sw.id}
        style={[
          styles.swapCard,
          { backgroundColor: colors.card, borderColor: colors.border, opacity: isSettled ? 0.65 : 1 },
        ]}
      >
        <View style={[styles.dirDot, { backgroundColor: accent }]} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.colleague, { color: colors.foreground }]}>{sw.colleagueName}</Text>
          <Text style={[styles.meta, { color: colors.mutedForeground }]}>
            {sw.shiftName} · {formatHours(sw.hours)} · {formatDate(sw.originalDate)}
          </Text>
          {sw.notes ? (
            <Text style={[styles.notes, { color: colors.mutedForeground }]} numberOfLines={2}>
              {sw.notes}
            </Text>
          ) : null}
          {isSettled && sw.settledDate ? (
            <Text style={[styles.settledLabel, { color: colors.income }]}>
              Quitada em {formatDate(sw.settledDate)}
            </Text>
          ) : null}
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={() => void onToggleSettle(sw.id)}
            style={({ pressed }) => [
              styles.settleBtn,
              {
                backgroundColor: isSettled ? colors.muted : colors.primary + "20",
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Feather
              name={isSettled ? "rotate-ccw" : "check"}
              size={14}
              color={isSettled ? colors.mutedForeground : colors.primary}
            />
            <Text
              style={[
                styles.settleText,
                { color: isSettled ? colors.mutedForeground : colors.primary },
              ]}
            >
              {isSettled ? "Reabrir" : "Quitar"}
            </Text>
          </Pressable>
          <Pressable onPress={() => confirmDelete(sw)} hitSlop={8} style={{ padding: 6 }}>
            <Feather name="trash-2" size={15} color={colors.destructive} />
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.income + "50" }]}>
          <Text style={[styles.summaryLabel, { color: colors.income }]}>Me devem</Text>
          <Text style={[styles.summaryValue, { color: colors.foreground }]}>
            {summary.owedToMeCount} {summary.owedToMeCount === 1 ? "plantão" : "plantões"}
          </Text>
          <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
            {formatHours(summary.owedToMeHours)}
          </Text>
        </View>

        <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.expense + "50" }]}>
          <Text style={[styles.summaryLabel, { color: colors.expense }]}>Eu devo</Text>
          <Text style={[styles.summaryValue, { color: colors.foreground }]}>
            {summary.iOweCount} {summary.iOweCount === 1 ? "plantão" : "plantões"}
          </Text>
          <Text style={[styles.summaryHint, { color: colors.mutedForeground }]}>
            {formatHours(summary.iOweHours)}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => setModalOpen(true)}
        style={({ pressed }) => [
          styles.addBtn,
          { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Feather name="repeat" size={16} color={colors.primaryForeground} />
        <Text style={[styles.addBtnText, { color: colors.primaryForeground }]}>Registrar Permuta</Text>
      </Pressable>

      {summary.owedToMe.length === 0 && summary.iOwe.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="repeat" size={30} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Nenhuma permuta em aberto</Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            Registre trocas com colegas para nunca esquecer quem deve plantão para quem.
          </Text>
        </View>
      ) : (
        <>
          {summary.owedToMe.length > 0 && (
            <View style={styles.group}>
              <Text style={[styles.groupTitle, { color: colors.income }]}>Plantões a Receber (Me devem)</Text>
              {summary.owedToMe.map(renderSwapCard)}
            </View>
          )}
          {summary.iOwe.length > 0 && (
            <View style={styles.group}>
              <Text style={[styles.groupTitle, { color: colors.expense }]}>Plantões a Pagar (Eu devo)</Text>
              {summary.iOwe.map(renderSwapCard)}
            </View>
          )}
        </>
      )}

      {summary.settled.length > 0 && (
        <View style={styles.group}>
          <Pressable
            onPress={() => setShowSettled((s) => !s)}
            style={styles.settledHeader}
          >
            <Text style={[styles.groupTitle, { color: colors.mutedForeground }]}>
              Quitadas ({summary.settled.length})
            </Text>
            <Feather
              name={showSettled ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.mutedForeground}
            />
          </Pressable>
          {showSettled && summary.settled.map(renderSwapCard)}
        </View>
      )}

      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.background }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Nova Permuta</Text>
              <Pressable onPress={() => setModalOpen(false)} hitSlop={12}>
                <Feather name="x" size={24} color={colors.foreground} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
              <View style={[styles.toggleGroup, { backgroundColor: colors.muted }]}>
                <Pressable
                  onPress={() => setDirection("owed_to_me")}
                  style={[styles.toggleBtn, direction === "owed_to_me" && { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.toggleText, { color: colors.foreground }]}>Colega me deve</Text>
                </Pressable>
                <Pressable
                  onPress={() => setDirection("i_owe")}
                  style={[styles.toggleBtn, direction === "i_owe" && { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.toggleText, { color: colors.foreground }]}>Eu devo ao colega</Text>
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Nome do colega</Text>
                <TextInput
                  value={colleagueName}
                  onChangeText={setColleagueName}
                  placeholder="Ex: Dr. Fulano"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Serviço / Local</Text>
                <TextInput
                  value={shiftName}
                  onChangeText={setShiftName}
                  placeholder="Ex: Plantão UTI Noturno"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>

              <View style={styles.row}>
                <View style={[styles.field, { flex: 1 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Data (AAAA-MM-DD)</Text>
                  <TextInput
                    value={originalDate}
                    onChangeText={setOriginalDate}
                    placeholder="2026-12-12"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                  />
                </View>
                <View style={[styles.field, { width: 100 }]}>
                  <Text style={[styles.label, { color: colors.mutedForeground }]}>Horas</Text>
                  <TextInput
                    value={hours}
                    onChangeText={setHours}
                    keyboardType="numeric"
                    placeholder="12"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.mutedForeground }]}>Observação (opcional)</Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Combinado devolver em janeiro"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>

              <Pressable
                onPress={handleCreate}
                style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Salvar Permuta</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingHorizontal: 20, gap: 14, marginTop: 12 },
  summaryRow: { flexDirection: "row", gap: 12 },
  summaryCard: { flex: 1, padding: 14, borderRadius: 18, borderWidth: 1, gap: 4 },
  summaryLabel: { fontSize: 11, fontFamily: "Inter_700Bold", textTransform: "uppercase" },
  summaryValue: { fontSize: 18, fontFamily: "Inter_700Bold" },
  summaryHint: { fontSize: 12, fontFamily: "Inter_500Medium" },
  addBtn: {
    height: 46,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addBtnText: { fontSize: 14, fontFamily: "Inter_700Bold" },
  emptyCard: { padding: 28, borderRadius: 20, borderWidth: 1, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 15, fontFamily: "Inter_700Bold" },
  emptySub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  group: { gap: 10 },
  groupTitle: { fontSize: 12, fontFamily: "Inter_700Bold", textTransform: "uppercase", letterSpacing: 0.4 },
  settledHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 4 },
  swapCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  dirDot: { width: 8, height: 36, borderRadius: 4 },
  colleague: { fontSize: 15, fontFamily: "Inter_700Bold" },
  meta: { fontSize: 12, fontFamily: "Inter_500Medium" },
  notes: { fontSize: 12, fontFamily: "Inter_400Regular", fontStyle: "italic" },
  settledLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  actions: { flexDirection: "row", alignItems: "center", gap: 4 },
  settleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  settleText: { fontSize: 12, fontFamily: "Inter_700Bold" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalCard: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, maxHeight: "88%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  toggleGroup: { flexDirection: "row", padding: 4, borderRadius: 14, gap: 4 },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  toggleText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  field: { gap: 6 },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  input: { height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 14, fontFamily: "Inter_500Medium" },
  row: { flexDirection: "row", gap: 12 },
  saveBtn: { height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center", marginTop: 4 },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_700Bold" },
});
