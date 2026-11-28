import React, { useEffect, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatDate, parseDecimalPtBr } from "@/lib/format";
import { parseDateString } from "@/lib/invoiceImport";
import { findDuplicateShift, findShiftConflicts, normalizeTime, parseHours, validateShiftForm } from "@/lib/shifts";
import type { Shift, ShiftRecurrenceType, ShiftRule, ShiftTemplate } from "@/lib/types";
import { PRESETS_COLORS, WEEKDAYS_SHORT } from "./constants";
import { styles } from "./styles";

const TIME_PRESETS = [
  { label: "07–19", start: "07:00", end: "19:00" },
  { label: "19–07", start: "19:00", end: "07:00" },
  { label: "24h", start: "07:00", end: "07:00" },
  { label: "07–13", start: "07:00", end: "13:00" },
  { label: "13–19", start: "13:00", end: "19:00" },
];

const CYCLE_PRESETS = [
  { label: "12×36", work: "12", off: "36" },
  { label: "24×48", work: "24", off: "48" },
  { label: "24×72", work: "24", off: "72" },
  { label: "12×60", work: "12", off: "60" },
];

type NewShiftModalProps = {
  visible: boolean;
  selectedDateStr: string;
  shifts: Shift[];
  shiftTemplates: ShiftTemplate[];
  onClose: () => void;
  onAddSingle: (input: Omit<Shift, "id" | "createdAt">) => Promise<Shift>;
  onAddRule: (input: Omit<ShiftRule, "id" | "createdAt">) => Promise<ShiftRule>;
  onGenerateFromRule: (ruleId: string, limitMonths?: number) => Promise<number>;
};

export function NewShiftModal({
  visible,
  selectedDateStr,
  shifts,
  shiftTemplates,
  onClose,
  onAddSingle,
  onAddRule,
  onGenerateFromRule,
}: NewShiftModalProps) {
  const colors = useColors();
  const [formMode, setFormMode] = useState<"single" | "recurrent">("single");
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<"ordinary" | "extra">("ordinary");
  const [formValue, setFormValue] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formExpectedPay, setFormExpectedPay] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formRecurrenceType, setFormRecurrenceType] = useState<ShiftRecurrenceType>("rotative");
  const [formWorkHours, setFormWorkHours] = useState("12");
  const [formOffHours, setFormOffHours] = useState("36");
  const [formWeekDays, setFormWeekDays] = useState<number[]>([]);
  const [formStartTime, setFormStartTime] = useState("07:00");
  const [formEndTime, setFormEndTime] = useState("19:00");
  const [formColor, setFormColor] = useState(PRESETS_COLORS[0]);

  useEffect(() => {
    if (visible) {
      setFormMode("single");
    }
  }, [visible]);

  const toggleWeekDay = (day: number) => {
    setFormWeekDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const resetAndClose = () => {
    setFormName("");
    setFormValue("");
    setFormLocation("");
    setFormExpectedPay("");
    setFormNotes("");
    setFormMode("single");
    onClose();
  };

  const saveSingle = async (payload: Omit<Shift, "id" | "createdAt">) => {
    await onAddSingle(payload);
    Alert.alert("Sucesso", "Plantão adicionado.");
    resetAndClose();
  };

  const handleSave = async () => {
    const workHours = parseHours(formWorkHours);
    const offHours = formOffHours.trim() === "" ? 0 : parseHours(formOffHours);
    const error = validateShiftForm({
      name: formName,
      startTime: formStartTime,
      endTime: formEndTime,
      recurrence:
        formMode === "recurrent"
          ? formRecurrenceType === "weekly"
            ? { type: "weekly", weekDays: formWeekDays }
            : { type: "rotative", workHours, offHours }
          : undefined,
    });
    if (error) {
      Alert.alert("Confira os dados", error);
      return;
    }

    let expectedPayDate: string | undefined;
    if (formMode === "single" && formType === "extra" && formExpectedPay.trim()) {
      const parsed = parseDateString(formExpectedPay);
      if (!parsed) {
        Alert.alert("Previsão de pagamento", "Use o formato DD/MM/AAAA, por exemplo 15/12/2026.");
        return;
      }
      expectedPayDate = parsed;
    }

    const startTime = normalizeTime(formStartTime)!;
    const endTime = normalizeTime(formEndTime)!;
    const valueNum = formType === "extra" ? parseDecimalPtBr(formValue) : undefined;
    const name = formName.trim();
    const location = formLocation.trim() || undefined;
    const notes = formNotes.trim() || undefined;

    if (formMode === "single") {
      if (findDuplicateShift(shifts, { date: selectedDateStr, name, startTime })) {
        Alert.alert("Plantão repetido", `Já existe "${name}" às ${startTime} neste dia.`);
        return;
      }

      const payload: Omit<Shift, "id" | "createdAt"> = {
        name,
        type: formType,
        value: valueNum,
        location,
        expectedPayDate,
        date: selectedDateStr,
        startTime,
        endTime,
        color: formColor,
        notes,
        isPaid: false,
      };

      const conflicts = findShiftConflicts(shifts, { date: selectedDateStr, startTime, endTime });
      if (conflicts.length > 0) {
        const msg = `Este horário conflita com "${conflicts[0]!.name}" (${conflicts[0]!.startTime}–${conflicts[0]!.endTime} em ${formatDate(conflicts[0]!.date)}). Deseja adicionar mesmo assim?`;
        if (Platform.OS === "web") {
          if (!window.confirm(msg)) return;
        } else {
          Alert.alert("Conflito de horário", msg, [
            { text: "Revisar", style: "cancel" },
            { text: "Adicionar mesmo assim", onPress: () => void saveSingle(payload) },
          ]);
          return;
        }
      }

      await saveSingle(payload);
      return;
    }

    const rule = await onAddRule({
      name,
      type: formType,
      value: valueNum,
      location,
      recurrenceType: formRecurrenceType,
      workHours: formRecurrenceType === "rotative" ? workHours : undefined,
      offHours: formRecurrenceType === "rotative" ? offHours : undefined,
      startDate: selectedDateStr,
      weekDays: formRecurrenceType === "weekly" ? formWeekDays : undefined,
      startTime,
      endTime,
      color: formColor,
    });

    const created = await onGenerateFromRule(rule.id, 3);
    Alert.alert("Sucesso", `Escala criada: ${created} plantões agendados nos próximos 3 meses.`);
    resetAndClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBg}>
        <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Adicionar Serviço</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            <View style={[styles.toggleGroup, { backgroundColor: colors.muted }]}>
              <Pressable
                onPress={() => setFormMode("single")}
                style={[styles.toggleBtn, formMode === "single" && { backgroundColor: colors.card }]}
              >
                <Text style={[styles.toggleText, { color: colors.foreground }]}>
                  Avulso ({selectedDateStr.slice(8, 10)}/{selectedDateStr.slice(5, 7)})
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFormMode("recurrent")}
                style={[styles.toggleBtn, formMode === "recurrent" && { backgroundColor: colors.card }]}
              >
                <Text style={[styles.toggleText, { color: colors.foreground }]}>Escala Recorrente</Text>
              </Pressable>
            </View>

            {shiftTemplates.length > 0 && (
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Preencher com Modelo</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {shiftTemplates.map((temp) => (
                    <Pressable
                      key={temp.id}
                      onPress={() => {
                        setFormName(temp.name);
                        setFormType(temp.type);
                        setFormValue(temp.value ? temp.value.toString().replace(".", ",") : "");
                        setFormLocation(temp.location ?? "");
                        setFormNotes(temp.notes ?? "");
                        setFormStartTime(temp.startTime);
                        setFormEndTime(temp.endTime);
                        if (temp.color) setFormColor(temp.color);
                      }}
                      style={({ pressed }) => [
                        styles.templatePill,
                        {
                          backgroundColor: colors.card,
                          borderColor: temp.color || colors.primary,
                          borderWidth: 1,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <View style={[styles.templatePillDot, { backgroundColor: temp.color || colors.primary }]} />
                      <Text style={[styles.templatePillText, { color: colors.foreground }]}>{temp.name}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Nome do Plantão/Serviço</Text>
              <TextInput
                value={formName}
                onChangeText={setFormName}
                placeholder="Ex: Plantão Hospital, Escala Hangar"
                placeholderTextColor={colors.mutedForeground}
                style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Local / Pagador (opcional)</Text>
              <TextInput
                value={formLocation}
                onChangeText={setFormLocation}
                placeholder="Ex: Hospital Santa Casa, Cooperativa, Prefeitura"
                placeholderTextColor={colors.mutedForeground}
                style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Tipo do Serviço</Text>
              <View style={[styles.toggleGroup, { backgroundColor: colors.muted }]}>
                <Pressable
                  onPress={() => setFormType("ordinary")}
                  style={[styles.toggleBtn, formType === "ordinary" && { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.toggleText, { color: colors.foreground }]}>Ordinário (Fixo)</Text>
                </Pressable>
                <Pressable
                  onPress={() => setFormType("extra")}
                  style={[styles.toggleBtn, formType === "extra" && { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.toggleText, { color: colors.foreground }]}>Extra (Remunerado)</Text>
                </Pressable>
              </View>
            </View>

            {formType === "extra" && (
              <View style={styles.row}>
                <View style={[styles.inputContainer, { flex: 1 }]}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Valor (R$)</Text>
                  <TextInput
                    value={formValue}
                    onChangeText={setFormValue}
                    placeholder="0,00"
                    keyboardType="decimal-pad"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                  />
                </View>
                {formMode === "single" && (
                  <View style={[styles.inputContainer, { flex: 1 }]}>
                    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Prev. pagto (opc.)</Text>
                    <TextInput
                      value={formExpectedPay}
                      onChangeText={setFormExpectedPay}
                      placeholder="DD/MM/AAAA"
                      keyboardType="numbers-and-punctuation"
                      placeholderTextColor={colors.mutedForeground}
                      style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                    />
                  </View>
                )}
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Horário rápido</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {TIME_PRESETS.map((p) => {
                  const active = formStartTime === p.start && formEndTime === p.end;
                  return (
                    <Pressable
                      key={p.label}
                      onPress={() => {
                        setFormStartTime(p.start);
                        setFormEndTime(p.end);
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primary + "1F" : colors.card,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontFamily: "Inter_600SemiBold",
                          color: active ? colors.primary : colors.mutedForeground,
                        }}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.row}>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Início</Text>
                <TextInput
                  value={formStartTime}
                  onChangeText={setFormStartTime}
                  placeholder="07:00"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Fim</Text>
                <TextInput
                  value={formEndTime}
                  onChangeText={setFormEndTime}
                  placeholder="19:00"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
            </View>

            {formMode === "recurrent" && (
              <View style={{ gap: 16 }}>
                <View style={styles.inputContainer}>
                  <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Tipo de Recorrência</Text>
                  <View style={[styles.toggleGroup, { backgroundColor: colors.muted }]}>
                    <Pressable
                      onPress={() => setFormRecurrenceType("rotative")}
                      style={[styles.toggleBtn, formRecurrenceType === "rotative" && { backgroundColor: colors.card }]}
                    >
                      <Text style={[styles.toggleText, { color: colors.foreground }]}>Ciclo (ex: 12x36)</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setFormRecurrenceType("weekly")}
                      style={[styles.toggleBtn, formRecurrenceType === "weekly" && { backgroundColor: colors.card }]}
                    >
                      <Text style={[styles.toggleText, { color: colors.foreground }]}>Semanal Fixa</Text>
                    </Pressable>
                  </View>
                </View>

                {formRecurrenceType === "rotative" ? (
                  <View style={{ gap: 12 }}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {CYCLE_PRESETS.map((cp) => {
                        const active = formWorkHours === cp.work && formOffHours === cp.off;
                        return (
                          <Pressable
                            key={cp.label}
                            onPress={() => {
                              setFormWorkHours(cp.work);
                              setFormOffHours(cp.off);
                            }}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderColor: active ? colors.primary : colors.border,
                              backgroundColor: active ? colors.primary + "1F" : colors.card,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontFamily: "Inter_600SemiBold",
                                color: active ? colors.primary : colors.mutedForeground,
                              }}
                            >
                              {cp.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={styles.row}>
                      <View style={[styles.inputContainer, { flex: 1 }]}>
                        <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Horas Trabalhadas</Text>
                        <TextInput
                          value={formWorkHours}
                          onChangeText={setFormWorkHours}
                          keyboardType="numeric"
                          style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                        />
                      </View>
                      <View style={[styles.inputContainer, { flex: 1 }]}>
                        <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Horas de Folga</Text>
                        <TextInput
                          value={formOffHours}
                          onChangeText={setFormOffHours}
                          keyboardType="numeric"
                          style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                        />
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={styles.inputContainer}>
                    <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Dias da Semana</Text>
                    <View style={styles.weekDaysGrid}>
                      {WEEKDAYS_SHORT.map((day, idx) => {
                        const selected = formWeekDays.includes(idx);
                        return (
                          <Pressable
                            key={idx}
                            onPress={() => toggleWeekDay(idx)}
                            style={[
                              styles.weekDayBubble,
                              { borderColor: colors.border },
                              selected && { backgroundColor: colors.primary, borderColor: colors.primary },
                            ]}
                          >
                            <Text
                              style={[
                                styles.weekDayBubbleText,
                                { color: colors.foreground },
                                selected && { color: colors.primaryForeground },
                              ]}
                            >
                              {day}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            )}

            {formMode === "single" && (
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Observações (opcional)</Text>
                <TextInput
                  value={formNotes}
                  onChangeText={setFormNotes}
                  placeholder="Setor, cobertura de colega, observações..."
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Cor de Destaque</Text>
              <View style={styles.colorPalette}>
                {PRESETS_COLORS.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setFormColor(c)}
                    style={[
                      styles.colorBubble,
                      { backgroundColor: c },
                      formColor === c && { borderWidth: 2, borderColor: colors.foreground },
                    ]}
                  />
                ))}
              </View>
            </View>

            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={[styles.saveText, { color: colors.primaryForeground }]}>Salvar Escala</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
