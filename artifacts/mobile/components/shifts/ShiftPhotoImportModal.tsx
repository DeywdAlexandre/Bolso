import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";

import { useSettings } from "@/contexts/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate } from "@/lib/format";
import { OpenRouterError } from "@/lib/openrouter";
import { pickReceiptFile, promptReceiptSource } from "@/lib/receiptPicker";
import { extractShiftsFromFile } from "@/lib/shiftPhotoAi";
import { ShiftPhotoParseError, type ExtractedShiftItem } from "@/lib/shiftPhotoPrompt";
import { findDuplicateShift, findShiftConflicts } from "@/lib/shifts";
import { showToast } from "@/lib/toast";
import type { Shift } from "@/lib/types";

import { PRESETS_COLORS } from "./constants";
import { styles as sharedStyles } from "./styles";

type Props = {
  visible: boolean;
  targetYearMonth: string; // YYYY-MM
  shifts: Shift[];
  onClose: () => void;
  onImport: (items: Omit<Shift, "id" | "createdAt">[]) => Promise<void>;
};

/** Importa múltiplos plantões de uma foto, print ou PDF de escala usando IA. */
export function ShiftPhotoImportModal({ visible, targetYearMonth, shifts, onClose, onImport }: Props) {
  const colors = useColors();
  const { apiKey, settings } = useSettings();

  const [personHint, setPersonHint] = useState("");
  const [defaultLocation, setDefaultLocation] = useState("");
  const [color, setColor] = useState(PRESETS_COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedShiftItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());

  const reset = () => {
    setExtracted([]);
    setSelectedIdx(new Set());
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handlePickAndScan = () => {
    if (loading) return;
    if (!apiKey) {
      Alert.alert(
        "IA não configurada",
        "Configure sua chave do OpenRouter em Ajustes para ler escalas por foto ou PDF.",
      );
      return;
    }
    promptReceiptSource((source) => {
      void (async () => {
        setLoading(true);
        try {
          const file = await pickReceiptFile(source);
          if (!file) return;
          const items = await extractShiftsFromFile({
            apiKey,
            model: settings.model,
            file,
            targetYearMonth,
            personHint: personHint.trim() || undefined,
            defaultLocation: defaultLocation.trim() || undefined,
          });
          setExtracted(items);
          const initial = new Set<number>();
          items.forEach((it, idx) => {
            const isDup = !!findDuplicateShift(shifts, it);
            if (!isDup) initial.add(idx);
          });
          setSelectedIdx(initial);
        } catch (err) {
          const msg =
            err instanceof ShiftPhotoParseError || err instanceof OpenRouterError
              ? err.message
              : "Não foi possível ler a escala. Tente uma foto mais nítida ou o PDF original.";
          Alert.alert("Leitura de escala", msg);
        } finally {
          setLoading(false);
        }
      })();
    });
  };

  const toggleIdx = (idx: number) => {
    setSelectedIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const selectedCount = selectedIdx.size;
  const enriched = useMemo(
    () =>
      extracted.map((it) => ({
        item: it,
        isDup: !!findDuplicateShift(shifts, it),
        hasConflict: findShiftConflicts(shifts, it).length > 0,
      })),
    [extracted, shifts],
  );

  const handleImport = async () => {
    if (selectedCount === 0 || saving) return;
    setSaving(true);
    try {
      const chosen: Omit<Shift, "id" | "createdAt">[] = [];
      extracted.forEach((it, idx) => {
        if (!selectedIdx.has(idx)) return;
        chosen.push({
          name: it.name,
          type: it.type,
          value: it.value,
          location: it.location || defaultLocation.trim() || undefined,
          date: it.date,
          startTime: it.startTime,
          endTime: it.endTime,
          color,
          notes: it.notes,
          isPaid: false,
        });
      });
      await onImport(chosen);
      showToast(`${chosen.length} ${chosen.length === 1 ? "plantão importado" : "plantões importados"}!`);
      handleClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = [
    sharedStyles.input,
    { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={sharedStyles.modalBg}>
        <View style={[sharedStyles.modalContent, { backgroundColor: colors.background, maxHeight: "90%" }]}>
          <View style={sharedStyles.modalHeader}>
            <Text style={[sharedStyles.modalTitle, { color: colors.foreground }]}>
              Ler escala (foto / PDF)
            </Text>
            <Pressable onPress={handleClose} hitSlop={12}>
              <Feather name="x" size={24} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
            {extracted.length === 0 ? (
              <>
                <Text style={{ color: colors.mutedForeground, fontSize: 13, lineHeight: 19 }}>
                  Envie uma foto, print do WhatsApp ou PDF da sua escala mensal. A IA extrai as datas e horários para você conferir antes de importar.
                </Text>

                <View style={sharedStyles.inputContainer}>
                  <Text style={[sharedStyles.inputLabel, { color: colors.mutedForeground }]}>
                    Seu nome na tabela (opcional)
                  </Text>
                  <TextInput
                    value={personHint}
                    onChangeText={setPersonHint}
                    placeholder="Ex: Deywd, Dr. Silva (para tabelas com várias pessoas)"
                    placeholderTextColor={colors.mutedForeground}
                    style={inputStyle}
                  />
                </View>

                <View style={sharedStyles.inputContainer}>
                  <Text style={[sharedStyles.inputLabel, { color: colors.mutedForeground }]}>
                    Local padrão (opcional)
                  </Text>
                  <TextInput
                    value={defaultLocation}
                    onChangeText={setDefaultLocation}
                    placeholder="Ex: Santa Casa, UPA Norte"
                    placeholderTextColor={colors.mutedForeground}
                    style={inputStyle}
                  />
                </View>

                <View style={sharedStyles.inputContainer}>
                  <Text style={[sharedStyles.inputLabel, { color: colors.mutedForeground }]}>
                    Cor dos plantões importados
                  </Text>
                  <View style={sharedStyles.colorPalette}>
                    {PRESETS_COLORS.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => setColor(c)}
                        style={[
                          sharedStyles.colorBubble,
                          { backgroundColor: c },
                          color === c && { borderWidth: 2, borderColor: colors.foreground },
                        ]}
                      />
                    ))}
                  </View>
                </View>

                <Pressable
                  onPress={handlePickAndScan}
                  disabled={loading}
                  style={({ pressed }) => [
                    sharedStyles.saveBtn,
                    {
                      backgroundColor: colors.primary,
                      opacity: pressed || loading ? 0.75 : 1,
                      flexDirection: "row",
                      gap: 8,
                    },
                  ]}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.primaryForeground} />
                  ) : (
                    <Feather name="camera" size={18} color={colors.primaryForeground} />
                  )}
                  <Text style={[sharedStyles.saveText, { color: colors.primaryForeground }]}>
                    {loading ? "Analisando escala..." : "Escolher foto ou PDF"}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={local.reviewHead}>
                  <Text style={{ color: colors.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                    {extracted.length} {extracted.length === 1 ? "plantão encontrado" : "plantões encontrados"}
                  </Text>
                  <Pressable onPress={reset} hitSlop={8}>
                    <Text style={{ color: colors.primary, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                      Ler outro arquivo
                    </Text>
                  </Pressable>
                </View>

                {enriched.map(({ item, isDup, hasConflict }, idx) => {
                  const checked = selectedIdx.has(idx);
                  return (
                    <Pressable
                      key={`${item.date}-${item.startTime}-${idx}`}
                      onPress={() => toggleIdx(idx)}
                      style={[
                        local.row,
                        {
                          backgroundColor: colors.card,
                          borderColor: checked ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          local.check,
                          {
                            borderColor: checked ? colors.primary : colors.mutedForeground,
                            backgroundColor: checked ? colors.primary : "transparent",
                          },
                        ]}
                      >
                        {checked && <Feather name="check" size={13} color={colors.primaryForeground} />}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <Text style={{ color: colors.foreground, fontFamily: "Inter_700Bold", fontSize: 14 }}>
                            {formatDate(item.date)} · {item.name}
                          </Text>
                          {isDup && (
                            <View style={[local.pill, { backgroundColor: colors.muted }]}>
                              <Text style={{ color: colors.mutedForeground, fontSize: 10, fontFamily: "Inter_700Bold" }}>
                                Já existe
                              </Text>
                            </View>
                          )}
                          {!isDup && hasConflict && (
                            <View style={[local.pill, { backgroundColor: colors.accent + "22" }]}>
                              <Text style={{ color: colors.accent, fontSize: 10, fontFamily: "Inter_700Bold" }}>
                                Conflito
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={{ color: colors.mutedForeground, fontSize: 12, fontFamily: "Inter_500Medium" }}>
                          {item.startTime}–{item.endTime}
                          {item.location ? ` · ${item.location}` : ""}
                          {item.type === "extra"
                            ? ` · Extra${item.value ? ` (${formatCurrency(item.value)})` : ""}`
                            : ""}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}

                <Pressable
                  onPress={handleImport}
                  disabled={selectedCount === 0 || saving}
                  style={({ pressed }) => [
                    sharedStyles.saveBtn,
                    {
                      backgroundColor: selectedCount > 0 ? colors.primary : colors.muted,
                      opacity: pressed || saving ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      sharedStyles.saveText,
                      { color: selectedCount > 0 ? colors.primaryForeground : colors.mutedForeground },
                    ]}
                  >
                    {saving
                      ? "Importando..."
                      : `Importar ${selectedCount} ${selectedCount === 1 ? "plantão" : "plantões"}`}
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const local = StyleSheet.create({
  reviewHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
});
