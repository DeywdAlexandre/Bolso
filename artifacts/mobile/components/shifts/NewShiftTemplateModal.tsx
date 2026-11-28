import React, { useEffect, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { parseDecimalPtBr } from "@/lib/format";
import { normalizeTime, validateShiftForm } from "@/lib/shifts";
import type { ShiftTemplate } from "@/lib/types";
import { PRESETS_COLORS } from "./constants";
import { styles } from "./styles";

const TIME_PRESETS = [
  { label: "07–19", start: "07:00", end: "19:00" },
  { label: "19–07", start: "19:00", end: "07:00" },
  { label: "24h", start: "07:00", end: "07:00" },
  { label: "07–13", start: "07:00", end: "13:00" },
  { label: "13–19", start: "13:00", end: "19:00" },
];

type NewShiftTemplateModalProps = {
  visible: boolean;
  editing?: ShiftTemplate | null;
  onClose: () => void;
  onSave: (input: Omit<ShiftTemplate, "id" | "createdAt" | "updatedAt">) => Promise<ShiftTemplate>;
  onUpdate?: (id: string, patch: Partial<ShiftTemplate>) => Promise<void>;
};

export function NewShiftTemplateModal({ visible, editing, onClose, onSave, onUpdate }: NewShiftTemplateModalProps) {
  const colors = useColors();
  const [templateName, setTemplateName] = useState("");
  const [templateLocation, setTemplateLocation] = useState("");
  const [templateType, setTemplateType] = useState<"ordinary" | "extra">("extra");
  const [templateValue, setTemplateValue] = useState("");
  const [templateStartTime, setTemplateStartTime] = useState("07:00");
  const [templateEndTime, setTemplateEndTime] = useState("19:00");
  const [templateColor, setTemplateColor] = useState(PRESETS_COLORS[0]);
  const [templateNotes, setTemplateNotes] = useState("");

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setTemplateName(editing.name);
      setTemplateLocation(editing.location ?? "");
      setTemplateType(editing.type);
      setTemplateValue(editing.value ? String(editing.value).replace(".", ",") : "");
      setTemplateStartTime(editing.startTime);
      setTemplateEndTime(editing.endTime);
      setTemplateColor(editing.color ?? PRESETS_COLORS[0]);
      setTemplateNotes(editing.notes ?? "");
    } else {
      setTemplateName("");
      setTemplateLocation("");
      setTemplateType("extra");
      setTemplateValue("");
      setTemplateStartTime("07:00");
      setTemplateEndTime("19:00");
      setTemplateColor(PRESETS_COLORS[0]);
      setTemplateNotes("");
    }
  }, [visible, editing]);

  const handleSave = async () => {
    const error = validateShiftForm({
      name: templateName,
      startTime: templateStartTime,
      endTime: templateEndTime,
    });
    if (error) {
      Alert.alert("Confira os dados", error);
      return;
    }

    const payload = {
      name: templateName.trim(),
      location: templateLocation.trim() || undefined,
      type: templateType,
      value: templateType === "extra" ? parseDecimalPtBr(templateValue) : undefined,
      startTime: normalizeTime(templateStartTime)!,
      endTime: normalizeTime(templateEndTime)!,
      color: templateColor,
      notes: templateNotes.trim() || undefined,
    };

    if (editing && onUpdate) {
      await onUpdate(editing.id, payload);
      Alert.alert("Sucesso", "Modelo atualizado.");
    } else {
      await onSave(payload);
      Alert.alert("Sucesso", "Modelo de plantão cadastrado.");
    }
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBg}>
        <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              {editing ? "Editar Modelo" : "Criar Novo Modelo"}
            </Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Nome do Modelo</Text>
              <TextInput
                value={templateName}
                onChangeText={setTemplateName}
                placeholder="Ex: GT EXTRA 11 AS 23H"
                placeholderTextColor={colors.mutedForeground}
                style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Local / Pagador (opcional)</Text>
              <TextInput
                value={templateLocation}
                onChangeText={setTemplateLocation}
                placeholder="Ex: Hospital Santa Casa, Cooperativa"
                placeholderTextColor={colors.mutedForeground}
                style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Tipo do Serviço</Text>
              <View style={[styles.toggleGroup, { backgroundColor: colors.muted }]}>
                <Pressable
                  onPress={() => setTemplateType("ordinary")}
                  style={[styles.toggleBtn, templateType === "ordinary" && { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.toggleText, { color: colors.foreground }]}>Ordinário (Fixo)</Text>
                </Pressable>
                <Pressable
                  onPress={() => setTemplateType("extra")}
                  style={[styles.toggleBtn, templateType === "extra" && { backgroundColor: colors.card }]}
                >
                  <Text style={[styles.toggleText, { color: colors.foreground }]}>Extra (Remunerado)</Text>
                </Pressable>
              </View>
            </View>

            {templateType === "extra" && (
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Valor (R$)</Text>
                <TextInput
                  value={templateValue}
                  onChangeText={setTemplateValue}
                  placeholder="0,00"
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
            )}

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Horário rápido</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {TIME_PRESETS.map((p) => {
                  const active = templateStartTime === p.start && templateEndTime === p.end;
                  return (
                    <Pressable
                      key={p.label}
                      onPress={() => {
                        setTemplateStartTime(p.start);
                        setTemplateEndTime(p.end);
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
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
                  value={templateStartTime}
                  onChangeText={setTemplateStartTime}
                  placeholder="07:00"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
              <View style={[styles.inputContainer, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Fim</Text>
                <TextInput
                  value={templateEndTime}
                  onChangeText={setTemplateEndTime}
                  placeholder="19:00"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
                />
              </View>
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Observações (opcional)</Text>
              <TextInput
                value={templateNotes}
                onChangeText={setTemplateNotes}
                placeholder="Setor, observação padrão..."
                placeholderTextColor={colors.mutedForeground}
                style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Cor de Destaque</Text>
              <View style={styles.colorPalette}>
                {PRESETS_COLORS.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setTemplateColor(c)}
                    style={[
                      styles.colorBubble,
                      { backgroundColor: c },
                      templateColor === c && { borderWidth: 2, borderColor: colors.foreground },
                    ]}
                  />
                ))}
              </View>
            </View>

            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.saveBtn, { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={[styles.saveText, { color: colors.primaryForeground }]}>
                {editing ? "Atualizar Modelo" : "Salvar Modelo"}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
