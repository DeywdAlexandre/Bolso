import React, { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { parseDecimalPtBr } from "@/lib/format";
import { normalizeTime, validateShiftForm } from "@/lib/shifts";
import type { ShiftTemplate } from "@/lib/types";
import { PRESETS_COLORS } from "./constants";
import { styles } from "./styles";

type NewShiftTemplateModalProps = {
  visible: boolean;
  onClose: () => void;
  onSave: (input: Omit<ShiftTemplate, "id" | "createdAt" | "updatedAt">) => Promise<ShiftTemplate>;
};

export function NewShiftTemplateModal({ visible, onClose, onSave }: NewShiftTemplateModalProps) {
  const colors = useColors();
  const [templateName, setTemplateName] = useState("");
  const [templateType, setTemplateType] = useState<"ordinary" | "extra">("extra");
  const [templateValue, setTemplateValue] = useState("");
  const [templateStartTime, setTemplateStartTime] = useState("07:00");
  const [templateEndTime, setTemplateEndTime] = useState("19:00");
  const [templateColor, setTemplateColor] = useState(PRESETS_COLORS[0]);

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

    await onSave({
      name: templateName.trim(),
      type: templateType,
      value: templateType === "extra" ? parseDecimalPtBr(templateValue) : undefined,
      startTime: normalizeTime(templateStartTime)!,
      endTime: normalizeTime(templateEndTime)!,
      color: templateColor,
    });

    setTemplateName("");
    setTemplateValue("");
    Alert.alert("Sucesso", "Modelo de plantão cadastrado.");
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalBg}>
        <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Criar Novo Modelo</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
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
              <Text style={[styles.saveText, { color: colors.primaryForeground }]}>Salvar Modelo</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
