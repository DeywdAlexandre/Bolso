import React, { useState, useMemo } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, fromIsoDay, toIsoDay } from "@/lib/format";
import { findDuplicateShift, formatHours, monthStats } from "@/lib/shifts";
import { summarizeShiftSwaps, summarizeUnpaidShifts } from "@/lib/shiftSwaps";
import type { Shift, ShiftTemplate } from "@/lib/types";
import { MONTHS } from "@/components/shifts/constants";
import { CalendarImportModal } from "@/components/shifts/CalendarImportModal";
import { NewShiftModal } from "@/components/shifts/NewShiftModal";
import { NewShiftTemplateModal } from "@/components/shifts/NewShiftTemplateModal";
import { ShiftReceiveModal, type ReceiveDetails } from "@/components/shifts/ShiftReceiveModal";
import { ShiftEditModal } from "@/components/shifts/ShiftEditModal";
import { ShiftReceivablesSection } from "@/components/shifts/ShiftReceivablesSection";
import { ShiftRulesModal } from "@/components/shifts/ShiftRulesModal";
import { ShiftSwapsSection } from "@/components/shifts/ShiftSwapsSection";
import { ShiftTemplatesModal } from "@/components/shifts/ShiftTemplatesModal";
import { ShiftsCalendar } from "@/components/shifts/ShiftsCalendar";
import { ShiftsDaySection } from "@/components/shifts/ShiftsDaySection";
import { styles } from "@/components/shifts/styles";

/** Valores longos encolhem para caber nas quatro colunas do resumo do mês. */
const statFont = (text: string) => (text.length > 10 ? 11 : text.length > 8 ? 12.5 : 15);

type ShiftsSubTab = "calendar" | "receivables" | "swaps";

export default function ShiftsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    shifts,
    shiftRules,
    shiftTemplates,
    shiftSwaps,
    addShift,
    removeShift,
    updateShift,
    addShiftRule,
    removeShiftRule,
    generateShiftsFromRule,
    addTransaction,
    updateTransaction,
    removeTransaction,
    addShiftTemplate,
    removeShiftTemplate,
    addShiftSwap,
    settleShiftSwap,
    removeShiftSwap,
  } = useAppData();

  const topPad = Platform.OS === "web" ? 15 : insets.top;

  const [subTab, setSubTab] = useState<ShiftsSubTab>("calendar");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [receivingShift, setReceivingShift] = useState<Shift | null>(null);

  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));

  const daysInMonth = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const days: (Date | null)[] = [];
    for (let i = 0; i < firstDayIndex; i++) days.push(null);
    for (let d = 1; d <= totalDays; d++) days.push(new Date(year, month, d));
    return days;
  }, [currentMonth]);

  const selectedDateStr = useMemo(() => toIsoDay(selectedDate), [selectedDate]);
  const todayStr = toIsoDay(new Date());

  const shiftsOfSelectedDay = useMemo(
    () => shifts.filter((s) => s.date === selectedDateStr),
    [shifts, selectedDateStr],
  );

  const monthlyStats = useMemo(
    () => monthStats(shifts, `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}`),
    [shifts, currentMonth],
  );

  const unpaidCount = useMemo(() => summarizeUnpaidShifts(shifts, todayStr).items.length, [shifts, todayStr]);
  const pendingSwapsCount = useMemo(() => {
    const s = summarizeShiftSwaps(shiftSwaps);
    return s.owedToMeCount + s.iOweCount;
  }, [shiftSwaps]);

  const handleEditShift = async (
    id: string,
    patch: Pick<Shift, "name" | "type" | "value" | "startTime" | "endTime">,
  ) => {
    const current = shifts.find((s) => s.id === id);
    await updateShift(id, patch);
    if (current?.isPaid && current.transactionId && patch.value !== current.value) {
      await updateTransaction(current.transactionId, {
        amount: patch.value ?? 0,
        description: `Escala Extra: ${patch.name}`,
      });
    }
    setEditingShift(null);
    Alert.alert("Sucesso", "Plantão atualizado.");
  };

  const handleTogglePaid = async (shift: Shift) => {
    if (shift.type !== "extra") return;
    if (shift.isPaid) {
      if (shift.transactionId) await removeTransaction(shift.transactionId);
      await updateShift(shift.id, { isPaid: false, transactionId: undefined });
    } else {
      setReceivingShift(shift);
    }
  };

  const handleConfirmReceive = async (shift: Shift, { accountId, paymentMethod, day }: ReceiveDetails) => {
    const tx = await addTransaction({
      type: "income",
      amount: shift.value || 0,
      categoryId: "cat_salary",
      description: `Escala Extra: ${shift.name}`,
      date: fromIsoDay(day).toISOString(),
      accountId,
      paymentMethod,
    });
    await updateShift(shift.id, { isPaid: true, transactionId: tx.id });
    setReceivingShift(null);
  };

  const handleDeleteShift = (id: string) => {
    const performDelete = async () => {
      const target = shifts.find((s) => s.id === id);
      if (target?.transactionId) await removeTransaction(target.transactionId);
      await removeShift(id);
    };

    if (Platform.OS === "web") {
      if (window.confirm("Deseja realmente remover este plantão da sua agenda?")) void performDelete();
    } else {
      Alert.alert("Excluir Plantão", "Deseja realmente remover este plantão da sua agenda?", [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: performDelete },
      ]);
    }
  };

  const handleDeleteRule = (id: string) => {
    const performDelete = async () => {
      await removeShiftRule(id);
      if (Platform.OS === "web") window.alert("Escala recorrente removida.");
      else Alert.alert("Sucesso", "Escala recorrente removida.");
    };

    const msg =
      "Ao excluir esta escala recorrente, todos os plantões futuros gerados por ela e não pagos também serão removidos. Confirmar?";
    if (Platform.OS === "web") {
      if (window.confirm(msg)) void performDelete();
    } else {
      Alert.alert("Excluir Regra", msg, [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: performDelete },
      ]);
    }
  };

  const handleApplyTemplateToDate = async (template: ShiftTemplate, dateStr: string) => {
    if (findDuplicateShift(shifts, { date: dateStr, name: template.name, startTime: template.startTime })) {
      Alert.alert("Plantão repetido", `"${template.name}" já está neste dia.`);
      return;
    }
    await addShift({
      name: template.name,
      type: template.type,
      value: template.value,
      location: template.location,
      date: dateStr,
      startTime: template.startTime,
      endTime: template.endTime,
      color: template.color,
      isPaid: false,
    });
    const d = fromIsoDay(dateStr);
    Alert.alert("Sucesso", `Plantão "${template.name}" adicionado em ${d.getDate()} de ${MONTHS[d.getMonth()]}.`);
  };

  const handleDeleteTemplate = (id: string) => {
    const performDelete = async () => {
      await removeShiftTemplate(id);
    };
    if (Platform.OS === "web") {
      if (window.confirm("Deseja realmente remover este modelo de plantão?")) void performDelete();
    } else {
      Alert.alert("Excluir Modelo", "Deseja realmente remover este modelo de plantão?", [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: performDelete },
      ]);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBackground, { backgroundColor: colors.primary, height: topPad + 140 }]} />

      <View style={[styles.header, { paddingTop: topPad + 12 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.subtitle, { color: colors.primaryForeground + "cc" }]}>Minhas Escalas</Text>
          <Text numberOfLines={1} style={[styles.title, { color: colors.primaryForeground }]}>Agenda de Serviços</Text>
        </View>
        <View style={styles.headerBadge}>
          <Text style={[styles.badgeLabel, { color: colors.primaryForeground + "aa" }]}>Extras (Mês)</Text>
          <Text style={[styles.badgeValue, { color: colors.primaryForeground }]}>
            {formatCurrency(monthlyStats.extraTotal)}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.statsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.statBox}>
            <Text style={[styles.statNum, { color: colors.primary }]}>{monthlyStats.countOrdinary + monthlyStats.countExtra}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Plantões</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={[styles.statNum, { color: colors.foreground }]}>{formatHours(monthlyStats.hours)}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Horas</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text numberOfLines={1} style={[styles.statNum, { color: colors.income, fontSize: statFont(formatCurrency(monthlyStats.extraPaid)) }]}>{formatCurrency(monthlyStats.extraPaid)}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Recebidos</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text numberOfLines={1} style={[styles.statNum, { color: colors.expense, fontSize: statFont(formatCurrency(monthlyStats.extraTotal - monthlyStats.extraPaid)) }]}>{formatCurrency(monthlyStats.extraTotal - monthlyStats.extraPaid)}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>A receber</Text>
          </View>
        </View>

        <View style={localStyles.subTabWrap}>
          <View style={[localStyles.subTabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {(
              [
                { key: "calendar", label: "Calendário" },
                { key: "receivables", label: unpaidCount > 0 ? `A Receber (${unpaidCount})` : "A Receber" },
                { key: "swaps", label: pendingSwapsCount > 0 ? `Permutas (${pendingSwapsCount})` : "Permutas" },
              ] as const
            ).map((tab) => {
              const active = subTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setSubTab(tab.key)}
                  style={[localStyles.subTabBtn, active && { backgroundColor: colors.primary }]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      localStyles.subTabText,
                      { color: active ? colors.primaryForeground : colors.mutedForeground },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {subTab === "calendar" && (
          <>
            <ShiftsCalendar
              currentMonth={currentMonth}
              daysInMonth={daysInMonth}
              selectedDateStr={selectedDateStr}
              shifts={shifts}
              onSelectDay={setSelectedDate}
              onPrevMonth={prevMonth}
              onNextMonth={nextMonth}
              showToday={
                selectedDateStr !== todayStr ||
                currentMonth.getMonth() !== new Date().getMonth() ||
                currentMonth.getFullYear() !== new Date().getFullYear()
              }
              onToday={() => {
                const now = new Date();
                setSelectedDate(now);
                setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
            />

            <ShiftsDaySection
              selectedDate={selectedDate}
              selectedDateStr={selectedDateStr}
              shiftsOfSelectedDay={shiftsOfSelectedDay}
              shiftTemplates={shiftTemplates}
              onOpenTemplates={() => setIsTemplatesModalOpen(true)}
              onOpenRules={() => setIsRulesModalOpen(true)}
              onOpenImport={() => setIsImportOpen(true)}
              onAddSingle={() => setIsNewModalOpen(true)}
              onApplyTemplate={handleApplyTemplateToDate}
              onTogglePaid={handleTogglePaid}
              onDeleteShift={handleDeleteShift}
              onEditShift={setEditingShift}
            />
          </>
        )}

        {subTab === "receivables" && (
          <ShiftReceivablesSection shifts={shifts} onReceive={setReceivingShift} />
        )}

        {subTab === "swaps" && (
          <ShiftSwapsSection
            swaps={shiftSwaps}
            onAdd={addShiftSwap}
            onToggleSettle={settleShiftSwap}
            onRemove={removeShiftSwap}
          />
        )}
      </ScrollView>

      {subTab === "calendar" && (
        <Pressable
          testID="fab-add-shift"
          accessibilityLabel="Adicionar plantão ou escala"
          onPress={() => setIsNewModalOpen(true)}
          style={[styles.fab, { backgroundColor: colors.primary, bottom: insets.bottom + 12 }]}
        >
          <Feather name="plus" size={24} color={colors.primaryForeground} />
        </Pressable>
      )}

      <NewShiftModal
        visible={isNewModalOpen}
        selectedDateStr={selectedDateStr}
        shifts={shifts}
        shiftTemplates={shiftTemplates}
        onClose={() => setIsNewModalOpen(false)}
        onAddSingle={addShift}
        onAddRule={addShiftRule}
        onGenerateFromRule={generateShiftsFromRule}
      />

      {Platform.OS !== "web" && (
        <CalendarImportModal
          visible={isImportOpen}
          shifts={shifts}
          templates={shiftTemplates}
          onClose={() => setIsImportOpen(false)}
          onImport={async (items) => {
            for (const item of items) {
              await addShift({ ...item, isPaid: false });
            }
          }}
        />
      )}

      <ShiftReceiveModal shift={receivingShift} onClose={() => setReceivingShift(null)} onConfirm={handleConfirmReceive} />
      <ShiftEditModal shift={editingShift} onClose={() => setEditingShift(null)} onSave={handleEditShift} />

      <ShiftRulesModal
        visible={isRulesModalOpen}
        shiftRules={shiftRules}
        onClose={() => setIsRulesModalOpen(false)}
        onDeleteRule={handleDeleteRule}
      />

      <ShiftTemplatesModal
        visible={isTemplatesModalOpen}
        shiftTemplates={shiftTemplates}
        onClose={() => setIsTemplatesModalOpen(false)}
        onNewTemplate={() => setIsNewTemplateModalOpen(true)}
        onDeleteTemplate={handleDeleteTemplate}
      />

      <NewShiftTemplateModal
        visible={isNewTemplateModalOpen}
        onClose={() => setIsNewTemplateModalOpen(false)}
        onSave={addShiftTemplate}
      />
    </View>
  );
}

const localStyles = StyleSheet.create({
  subTabWrap: { paddingHorizontal: 20, marginTop: 14 },
  subTabBar: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  subTabText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
  },
});
