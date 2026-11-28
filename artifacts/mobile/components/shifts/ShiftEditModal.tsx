import React, { useEffect, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { addDaysIso, formatDate, parseDecimalPtBr } from "@/lib/format";
import { parseDateString } from "@/lib/invoiceImport";
import { findShiftConflicts, normalizeTime, validateShiftForm } from "@/lib/shifts";
import type { Shift } from "@/lib/types";

import { PRESETS_COLORS } from "./constants";
import { styles } from "./styles";

const TIME_PRESETS = [
  { label: "Diurno 07–19", start: "07:00", end: "19:00" },
  { label: "Noturno 19–07", start: "19:00", end: "07:00" },
  { label: "24h 07–07", start: "07:00", end: "07:00" },
  { label: "Manhã 07–13", start: "07:00", end: "13:00" },
  { label: "Tarde 13–19", start: "13:00", end: "19:00" },
];

export type ShiftEditPatch = Pick<
  Shift,
  "name" | "type" | "value" | "location" | "date" | "startTime" | "endTime" | "color" | "expectedPayDate" | "notes"
>;

type Props = {
  shift: Shift | null;
  allShifts: Shift[];
  onClose: () => void;
  onSave: (id: string, patch: ShiftEditPatch) => void;
  onCreateSwap?: (shift: Shift) => void;
};

/** Edita todos os campos de um plantão (nome, local, data, tipo, valor, previsão, horários, cor e observações). */
export function ShiftEditModal({ shift, allShifts, onClose, onSave, onCreateSwap }: Props) {
  const colors = useColors();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState<"ordinary" | "extra">("ordinary");
  const [value, setValue] = useState("");
  const [expectedPayStr, setExpectedPayStr] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [color, setColor] = useState(PRESETS_COLORS[0]);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!shift) return;
    setName(shift.name);
    setLocation(shift.location ?? "");
    setDate(shift.date);
    setType(shift.type);
    setValue(shift.value ? String(shift.value).replace(".", ",") : "");
    setExpectedPayStr(shift.expectedPayDate ? formatDate(shift.expectedPayDate) : "");
    setStart(shift.startTime);
    setEnd(shift.endTime);
    setColor(shift.color ?? PRESETS_COLORS[0]);
    setNotes(shift.notes ?? "");
  }, [shift]);

  if (!shift) return null;
  const typeLocked = !!shift.isPaid;

  const commitSave = (patch: ShiftEditPatch) => {
    onSave(shift.id, patch);
  };

  const save = () => {
    const error = validateShiftForm({ name, startTime: start, endTime: end });
    if (error) {
      Alert.alert("Plantão", error);
      return;
    }

    let expectedPayDate: string | undefined;
    if (type === "extra" && expectedPayStr.trim()) {
      const parsed = parseDateString(expectedPayStr);
      if (!parsed) {
        Alert.alert("Previsão de pagamento", "Use o formato DD/MM/AAAA, por exemplo 15/12/2026.");
        return;
      }
      expectedPayDate = parsed;
    }

    const startTime = normalizeTime(start)!;
    const endTime = normalizeTime(end)!;
    const patch: ShiftEditPatch = {
      name: name.trim(),
      location: location.trim() || undefined,
      date,
      type,
      value: type === "extra" ? parseDecimalPtBr(value) : undefined,
      expectedPayDate,
      startTime,
      endTime,
      color,
      notes: notes.trim() || undefined,
    };

    const conflicts = findShiftConflicts(allShifts, { date, startTime, endTime }, shift.id);
    if (conflicts.length > 0) {
      const msg = `Este horário conflita com "${conflicts[0]!.name}" (${conflicts[0]!.startTime}–${conflicts[0]!.endTime} em ${formatDate(conflicts[0]!.date)}). Salvar mesmo assim?`;
      if (Platform.OS === "web") {
        if (!window.confirm(msg)) return;
      } else {
        Alert.alert("Conflito de horário", msg, [
          { text: "Revisar", style: "cancel" },
          { text: "Salvar mesmo assim", onPress: () => commitSave(patch) },
        ]);
        return;
      }
    }

    commitSave(patch);
  };

  const input = [styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBg}>
        <View style={[styles.modalContent, { backgroundColor: colors.background, maxHeight: "90%" }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Editar plantão</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fechar">
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Nome</Text>
              <TextInput value={name} onChangeText={setName} placeholderTextColor={colors.mutedForeground} style={input} />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Local / Pagador (opcional)</Text>
              <TextInput
                value={location}
                onChangeText={setLocation}
                placeholder="Ex: Hospital Santa Casa, Cooperativa"
                placeholderTextColor={colors.mutedForeground}
                style={input}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Data</Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  borderRadius: 14,
                  borderWidth: 1,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                }}
              >
                <Pressable onPress={() => setDate((d) => addDaysIso(d, -1))} hitSlop={10}>
                  <Feather name="chevron-left" size={20} color={colors.foreground} />
                </Pressable>
                <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 15 }}>
                  {formatDate(date)}
                </Text>
                <Pressable onPress={() => setDate((d) => addDaysIso(d, 1))} hitSlop={10}>
                  <Feather name="chevron-right" size={20} color={colors.foreground} />
                </Pressable>
              </View>
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Tipo</Text>
              <View style={[styles.toggleGroup, { backgroundColor: colors.muted, opacity: typeLocked ? 0.5 : 1 }]}>
                {(["ordinary", "extra"] as const).map((t) => (
                  <Pressable
                    key={t}
                    disabled={typeLocked}
                    onPress={() => setType(t)}
                    style={[styles.toggleBtn, type === t && { backgroundColor: colors.card }]}
                  >
                    <Text style={[styles.toggleText, { color: colors.foreground }]}>
                      {t === "ordinary" ? "Ordinário (Fixo)" : "Extra (Remunerado)"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {typeLocked && (
                <Text style={{ color: colors.mutedForeground, fontSize: 11 }}>
                  Este plantão já foi recebido. Desfaça o recebimento para mudar o tipo.
                </Text>
              )}
            </View>

            {type === "extra" && (
              <View style={styles.row}>
                <View style={[styles.inputContainer, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Valor (R$)</Text>
                  <TextInput
                    value={value}
                    onChangeText={setValue}
                    keyboardType="decimal-pad"
                    placeholder="0,00"
                    placeholderTextColor={colors.mutedForeground}
                    style={input}
                  />
                </View>
                <View style={[styles.inputContainer, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Previsão pagto</Text>
                  <TextInput
                    value={expectedPayStr}
                    onChangeText={setExpectedPayStr}
                    keyboardType="numbers-and-punctuation"
                    placeholder="DD/MM/AAAA"
                    placeholderTextColor={colors.mutedForeground}
                    style={input}
                  />
                </View>
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Horário rápido</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {TIME_PRESETS.map((p) => (
                  <Pressable
                    key={p.label}
                    onPress={() => {
                      setStart(p.start);
                      setEnd(p.end);
                    }}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: start === p.start && end === p.end ? colors.primary : colors.border,
                      backgroundColor: start === p.start && end === p.end ? colors.primary + "1F" : colors.card,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: "Inter_600SemiBold",
                        color: start === p.start && end === p.end ? colors.primary : colors.mutedForeground,
                      }}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            <View style={styles.row}>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Início</Text>
                <TextInput value={start} onChangeText={setStart} placeholder="07:00" placeholderTextColor={colors.mutedForeground} style={input} />
              </View>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Fim</Text>
                <TextInput value={end} onChangeText={setEnd} placeholder="19:00" placeholderTextColor={colors.mutedForeground} style={input} />
              </View>
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Cor de Destaque</Text>
              <View style={styles.colorPalette}>
                {PRESETS_COLORS.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setColor(c)}
                    style={[
                      styles.colorBubble,
                      { backgroundColor: c },
                      color === c && { borderWidth: 2, borderColor: colors.foreground },
                    ]}
                  />
                ))}
              </View>
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Observações (opcional)</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Setor, cobertura de colega, número do lote..."
                placeholderTextColor={colors.mutedForeground}
                style={input}
              />
            </View>

            {onCreateSwap && (
              <Pressable
                onPress={() => onCreateSwap(shift)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                }}
              >
                <Feather name="repeat" size={15} color={colors.primary} />
                <Text style={{ color: colors.primary, fontFamily: "Inter_600SemiBold", fontSize: 13 }}>
                  Registrar permuta deste plantão
                </Text>
              </Pressable>
            )}

            <Pressable onPress={save} style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}>
              <Text style={[styles.saveText, { color: colors.primaryForeground }]}>Salvar alterações</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
