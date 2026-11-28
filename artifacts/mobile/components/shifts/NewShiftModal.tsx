import React, { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { parseDecimalPtBr } from "@/lib/format";
import { findDuplicateShift, normalizeTime, parseHours, validateShiftForm } from "@/lib/shifts";
import type { Shift, ShiftRecurrenceType, ShiftRule, ShiftTemplate } from "@/lib/types";
import { PRESETS_COLORS, WEEKDAYS_SHORT } from "./constants";
import { styles } from "./styles";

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

    const startTime = normalizeTime(formStartTime)!;
    const endTime = normalizeTime(formEndTime)!;
    const valueNum = formType === "extra" ? parseDecimalPtBr(formValue) : undefined;
    const name = formName.trim();
    const location = formLocation.trim() || undefined;

    if (formMode === "single") {
      if (findDuplicateShift(shifts, { date: selectedDateStr, name, startTime })) {
        Alert.alert("Plantão repetido", `Já existe "${name}" às ${startTime} neste dia.`);
        return;
      }
      await onAddSingle({
        name,
        type: formType,
        value: valueNum,
        location,
        date: selectedDateStr,
        startTime,
        endTime,
        color: formColor,
        isPaid: false,
      });
      Alert.alert("Sucesso", "Plantão adicionado.");
    } else {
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
    }

    setFormName("");
    setFormValue("");
    setFormLocation("");
    setFormMode("single");
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalBg}>
        <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Adicionar Serviço</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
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
                        setFormValue(temp.value ? temp.value.toString() : "");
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
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Valor por Plantão (R$)</Text>
                <TextInput
                  value={formValue}
                  onChangeText={setFormValue}
                  placeholder="0,00"
                  keyboardType="numeric"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
            )}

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
              <View style={{ gap: 20 }}>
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
