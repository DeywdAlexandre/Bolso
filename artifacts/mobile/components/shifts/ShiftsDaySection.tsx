import React from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate } from "@/lib/format";
import { findShiftConflicts, formatHours, shiftHours } from "@/lib/shifts";
import type { Shift, ShiftTemplate } from "@/lib/types";

import { MONTHS } from "./constants";
import { styles } from "./styles";

type Props = {
  selectedDate: Date;
  selectedDateStr: string;
  shiftsOfSelectedDay: Shift[];
  allShifts: Shift[];
  shiftTemplates: ShiftTemplate[];
  paintTemplate?: ShiftTemplate | null;
  onStartPaint?: (template: ShiftTemplate) => void;
  onStopPaint?: () => void;
  onOpenTemplates: () => void;
  onOpenRules: () => void;
  onOpenImport?: () => void;
  onOpenPhotoImport?: () => void;
  onAddSingle: () => void;
  onApplyTemplate: (template: ShiftTemplate, dateStr: string) => void;
  onTogglePaid: (shift: Shift) => void;
  onDeleteShift: (id: string) => void;
  onEditShift: (shift: Shift) => void;
};

export function ShiftsDaySection({
  selectedDate,
  selectedDateStr,
  shiftsOfSelectedDay,
  allShifts,
  shiftTemplates,
  paintTemplate,
  onStartPaint,
  onStopPaint,
  onOpenTemplates,
  onOpenRules,
  onOpenImport,
  onOpenPhotoImport,
  onAddSingle,
  onApplyTemplate,
  onTogglePaid,
  onDeleteShift,
  onEditShift,
}: Props) {
  const colors = useColors();

  return (
    <View style={styles.daySection}>
      <View style={styles.daySectionHeader}>
        <Text style={[styles.daySectionTitle, { color: colors.foreground }]}>
          {selectedDate.getDate()} de {MONTHS[selectedDate.getMonth()]}
        </Text>
      </View>

      {/* Barra de ações rápidas do módulo */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
      >
        {onOpenPhotoImport && (
          <Pressable
            onPress={() => onOpenPhotoImport()}
            style={({ pressed }) => [
              styles.rulesBtn,
              { backgroundColor: colors.primary + "20", opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Feather name="camera" size={14} color={colors.primary} />
            <Text style={[styles.rulesBtnText, { color: colors.primary }]}>Ler Foto / PDF</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => onOpenTemplates()}
          style={({ pressed }) => [styles.rulesBtn, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Feather name="list" size={14} color={colors.primary} />
          <Text style={[styles.rulesBtnText, { color: colors.primary }]}>Modelos</Text>
        </Pressable>
        {onOpenImport && Platform.OS !== "web" && (
          <Pressable
            onPress={() => onOpenImport()}
            style={({ pressed }) => [styles.rulesBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Feather name="download" size={14} color={colors.primary} />
            <Text style={[styles.rulesBtnText, { color: colors.primary }]}>Agenda</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => onOpenRules()}
          style={({ pressed }) => [styles.rulesBtn, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Feather name="sliders" size={14} color={colors.primary} />
          <Text style={[styles.rulesBtnText, { color: colors.primary }]}>Regras</Text>
        </Pressable>
      </ScrollView>

      {shiftsOfSelectedDay.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="calendar" size={24} color={colors.mutedForeground} style={{ marginBottom: 8 }} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Nenhum plantão ou serviço para este dia.
          </Text>
          <Pressable
            onPress={onAddSingle}
            style={[styles.addSingleBtn, { backgroundColor: colors.primary + "15" }]}
          >
            <Feather name="plus" size={14} color={colors.primary} />
            <Text style={[styles.addSingleBtnText, { color: colors.primary }]}>Adicionar Plantão</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.shiftsList}>
          {shiftsOfSelectedDay.map((s) => {
            const isExtra = s.type === "extra";
            const indicatorColor = s.color || (isExtra ? "#10b981" : "#3b82f6");
            const conflicts = findShiftConflicts(allShifts, s, s.id);
            const hasConflict = conflicts.length > 0;

            return (
              <View
                key={s.id}
                style={[
                  styles.shiftRow,
                  {
                    backgroundColor: colors.card,
                    borderColor: hasConflict ? colors.destructive + "70" : colors.border,
                  },
                ]}
              >
                <View style={[styles.shiftTypeIndicator, { backgroundColor: indicatorColor }]} />
                <View style={styles.shiftDetails}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <Text style={[styles.shiftName, { color: colors.foreground }]}>{s.name}</Text>
                    {hasConflict && (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 3,
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 6,
                          backgroundColor: colors.destructive + "18",
                        }}
                      >
                        <Feather name="alert-triangle" size={10} color={colors.destructive} />
                        <Text style={{ fontSize: 10, fontFamily: "Inter_700Bold", color: colors.destructive }}>
                          Conflito
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={[styles.shiftTime, { color: colors.mutedForeground }]}>
                    <Feather name="clock" size={12} /> {s.startTime} às {s.endTime} · {formatHours(shiftHours(s.startTime, s.endTime))}
                  </Text>

                  {s.location ? (
                    <Text style={[styles.shiftTime, { color: colors.mutedForeground }]} numberOfLines={1}>
                      <Feather name="map-pin" size={11} /> {s.location}
                    </Text>
                  ) : null}

                  {isExtra && (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <Text style={[styles.shiftValue, { color: colors.income }]}>
                        {formatCurrency(s.value || 0)}
                      </Text>
                      {!s.isPaid && s.expectedPayDate ? (
                        <Text style={{ fontSize: 11, fontFamily: "Inter_500Medium", color: colors.mutedForeground }}>
                          Prev. {formatDate(s.expectedPayDate)}
                        </Text>
                      ) : null}
                    </View>
                  )}

                  {s.notes ? (
                    <Text
                      style={{
                        fontSize: 11,
                        fontFamily: "Inter_400Regular",
                        fontStyle: "italic",
                        color: colors.mutedForeground,
                        marginTop: 2,
                      }}
                      numberOfLines={2}
                    >
                      {s.notes}
                    </Text>
                  ) : null}
                </View>

                {isExtra && (
                  <Pressable
                    onPress={() => onTogglePaid(s)}
                    style={[
                      styles.paidBadge,
                      {
                        backgroundColor: s.isPaid ? colors.income + "20" : colors.muted,
                        borderColor: s.isPaid ? colors.income : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.paidBadgeText, { color: s.isPaid ? colors.income : colors.mutedForeground }]}>
                      {s.isPaid ? "Recebido" : "Confirmar"}
                    </Text>
                  </Pressable>
                )}

                <Pressable onPress={() => onEditShift(s)} hitSlop={12} style={styles.deleteShiftBtn} accessibilityLabel={`Editar ${s.name}`}>
                  <Feather name="edit-2" size={16} color={colors.mutedForeground} />
                </Pressable>

                <Pressable onPress={() => onDeleteShift(s.id)} hitSlop={12} style={styles.deleteShiftBtn} accessibilityLabel={`Excluir ${s.name}`}>
                  <Feather name="trash-2" size={16} color={colors.destructive} />
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {/* Faixa sempre disponível de modelos rápidos + modo pintar calendário */}
      {shiftTemplates.length > 0 && (
        <View style={[styles.quickTemplatesBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
            <Text style={[styles.quickTemplatesTitle, { color: colors.mutedForeground }]}>
              Modelos Rápidos (toque para aplicar · segure ou use pincel para pintar)
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
            {shiftTemplates.map((temp) => {
              const isPainting = paintTemplate?.id === temp.id;
              const dotColor = temp.color || colors.primary;
              return (
                <View
                  key={temp.id}
                  style={[
                    styles.quickTemplateItem,
                    {
                      backgroundColor: isPainting ? dotColor + "18" : colors.background,
                      borderColor: isPainting ? dotColor : colors.border,
                      paddingRight: 8,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => onApplyTemplate(temp, selectedDateStr)}
                    onLongPress={() => {
                      if (isPainting) onStopPaint?.();
                      else onStartPaint?.(temp);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <View style={[styles.quickTemplateDot, { backgroundColor: dotColor }]} />
                    <View>
                      <Text style={[styles.quickTemplateName, { color: colors.foreground }]} numberOfLines={1}>
                        {temp.name}
                      </Text>
                      <Text style={[styles.quickTemplateTime, { color: colors.mutedForeground }]}>
                        {temp.startTime}–{temp.endTime}
                      </Text>
                    </View>
                  </Pressable>
                  {onStartPaint && (
                    <Pressable
                      onPress={() => (isPainting ? onStopPaint?.() : onStartPaint(temp))}
                      hitSlop={8}
                      accessibilityLabel={isPainting ? `Parar de pintar ${temp.name}` : `Pintar calendário com ${temp.name}`}
                      style={{
                        marginLeft: 4,
                        padding: 6,
                        borderRadius: 8,
                        backgroundColor: isPainting ? dotColor : colors.card,
                        borderWidth: 1,
                        borderColor: isPainting ? dotColor : colors.border,
                      }}
                    >
                      <Feather name="edit-3" size={12} color={isPainting ? "#fff" : colors.mutedForeground} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
