import React, { useCallback, useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import * as Sharing from "expo-sharing";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, fromIsoDay, toIsoDay } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import { buildMonthScheduleIcs, formatMonthScheduleText } from "@/lib/shiftExport";
import { exportShiftsToDeviceCalendar } from "@/lib/native/calendarExport";
import { findDuplicateShift, formatHours, monthInsights, monthStats, shiftHours } from "@/lib/shifts";
import { summarizeShiftSwaps, summarizeUnpaidShifts } from "@/lib/shiftSwaps";
import { showToast } from "@/lib/toast";
import type { Shift, ShiftTemplate } from "@/lib/types";
import { MONTHS } from "@/components/shifts/constants";
import { CalendarImportModal } from "@/components/shifts/CalendarImportModal";
import { NewShiftModal } from "@/components/shifts/NewShiftModal";
import { NewShiftTemplateModal } from "@/components/shifts/NewShiftTemplateModal";
import { ShiftEditModal, type ShiftEditPatch } from "@/components/shifts/ShiftEditModal";
import { ShiftMonthInsightsCard } from "@/components/shifts/ShiftMonthInsightsCard";
import { ShiftPhotoImportModal } from "@/components/shifts/ShiftPhotoImportModal";
import { ShiftReceivablesSection } from "@/components/shifts/ShiftReceivablesSection";
import { ShiftReceiveModal, type ReceiveDetails } from "@/components/shifts/ShiftReceiveModal";
import { ShiftRulesModal } from "@/components/shifts/ShiftRulesModal";
import { ShiftSwapsSection, type SwapPreset } from "@/components/shifts/ShiftSwapsSection";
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
    updateShiftTemplate,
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
  const [isPhotoImportOpen, setIsPhotoImportOpen] = useState(false);
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ShiftTemplate | null>(null);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [receivingShifts, setReceivingShifts] = useState<Shift[]>([]);
  const [paintTemplate, setPaintTemplate] = useState<ShiftTemplate | null>(null);
  const [swapPreset, setSwapPreset] = useState<SwapPreset | null>(null);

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
  const currentYearMonth = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}`;

  const shiftsOfSelectedDay = useMemo(
    () => shifts.filter((s) => s.date === selectedDateStr),
    [shifts, selectedDateStr],
  );

  const monthlyStats = useMemo(
    () => monthStats(shifts, currentYearMonth),
    [shifts, currentYearMonth],
  );

  const monthInsightsData = useMemo(
    () => monthInsights(shifts, currentMonth.getFullYear(), currentMonth.getMonth()),
    [shifts, currentMonth],
  );

  const conflictDaysSet = useMemo(
    () => new Set(monthInsightsData.conflictDays),
    [monthInsightsData],
  );

  const unpaidCount = useMemo(() => summarizeUnpaidShifts(shifts, todayStr).items.length, [shifts, todayStr]);
  const pendingSwapsCount = useMemo(() => {
    const s = summarizeShiftSwaps(shiftSwaps);
    return s.owedToMeCount + s.iOweCount;
  }, [shiftSwaps]);

  /** Remove ou recalcula a transação ligada a um plantão (preservando lotes recebidos juntos). */
  const detachShiftTransaction = useCallback(
    async (shift: Shift) => {
      if (!shift.transactionId) return;
      const siblings = shifts.filter((s) => s.id !== shift.id && s.transactionId === shift.transactionId);
      if (siblings.length === 0) {
        await removeTransaction(shift.transactionId);
      } else {
        const remainingAmount = roundMoney(siblings.reduce((sum, s) => sum + (s.value || 0), 0));
        await updateTransaction(shift.transactionId, {
          amount: remainingAmount,
          description:
            siblings.length === 1
              ? `Escala Extra: ${siblings[0]!.name}`
              : `Escala Extra (${siblings.length} plantões)`,
        });
      }
    },
    [shifts, removeTransaction, updateTransaction],
  );

  const handleEditShift = async (id: string, patch: ShiftEditPatch) => {
    const current = shifts.find((s) => s.id === id);
    const shouldClearPayment = current?.isPaid && patch.type === "ordinary";
    if (shouldClearPayment && current) {
      await detachShiftTransaction(current);
      await updateShift(id, { ...patch, isPaid: false, transactionId: undefined });
    } else {
      await updateShift(id, patch);
      if (current?.isPaid && current.transactionId && (patch.value !== current.value || patch.name !== current.name)) {
        const siblings = shifts.filter((s) => s.id !== id && s.transactionId === current.transactionId);
        if (siblings.length === 0) {
          await updateTransaction(current.transactionId, {
            amount: patch.value ?? 0,
            description: `Escala Extra: ${patch.name}`,
          });
        } else {
          const newTotal = roundMoney(
            (patch.value ?? 0) + siblings.reduce((sum, s) => sum + (s.value || 0), 0),
          );
          await updateTransaction(current.transactionId, { amount: newTotal });
        }
      }
    }
    setEditingShift(null);
    showToast("Plantão atualizado!");
  };

  const handleTogglePaid = async (shift: Shift) => {
    if (shift.type !== "extra") return;
    if (shift.isPaid) {
      await detachShiftTransaction(shift);
      await updateShift(shift.id, { isPaid: false, transactionId: undefined });
      showToast("Recebimento desfeito.", "info");
    } else {
      setReceivingShifts([shift]);
    }
  };

  const handleConfirmReceive = async (
    targets: Shift[],
    { accountId, paymentMethod, day, singleTransaction }: ReceiveDetails,
  ) => {
    if (targets.length === 0) return;
    const txDate = fromIsoDay(day).toISOString();

    if (singleTransaction && targets.length > 1) {
      const totalAmount = roundMoney(targets.reduce((sum, s) => sum + (s.value || 0), 0));
      const tx = await addTransaction({
        type: "income",
        amount: totalAmount,
        categoryId: "cat_salary",
        description: `Escala Extra (${targets.length} plantões)`,
        date: txDate,
        accountId,
        paymentMethod,
      });
      for (const s of targets) {
        await updateShift(s.id, { isPaid: true, transactionId: tx.id });
      }
    } else {
      for (const s of targets) {
        const tx = await addTransaction({
          type: "income",
          amount: s.value || 0,
          categoryId: "cat_salary",
          description: `Escala Extra: ${s.name}`,
          date: txDate,
          accountId,
          paymentMethod,
        });
        await updateShift(s.id, { isPaid: true, transactionId: tx.id });
      }
    }
    setReceivingShifts([]);
    showToast(
      targets.length === 1
        ? "Plantão marcado como recebido!"
        : `${targets.length} plantões recebidos!`,
    );
  };

  const handleDeleteShift = (id: string) => {
    const performDelete = async () => {
      const target = shifts.find((s) => s.id === id);
      if (target) await detachShiftTransaction(target);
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
      showToast("Escala recorrente removida.");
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

  const handleExtendRule = async (id: string) => {
    await generateShiftsFromRule(id, 6);
    showToast("Escala estendida por mais 6 meses!");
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
      notes: template.notes,
      date: dateStr,
      startTime: template.startTime,
      endTime: template.endTime,
      color: template.color,
      isPaid: false,
    });
    const d = fromIsoDay(dateStr);
    showToast(`"${template.name}" adicionado em ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleCalendarDayPress = async (day: Date) => {
    setSelectedDate(day);
    if (!paintTemplate) return;

    const dateStr = toIsoDay(day);
    const existing = shifts.find(
      (s) =>
        s.date === dateStr &&
        s.name.trim().toLowerCase() === paintTemplate.name.trim().toLowerCase() &&
        s.startTime === paintTemplate.startTime,
    );

    if (Platform.OS !== "web") {
      void Haptics.selectionAsync();
    }

    if (existing) {
      if (existing.isPaid) {
        showToast("Plantão já recebido — desmarque antes de remover.", "info");
        return;
      }
      await removeShift(existing.id);
      showToast(`Removido de ${formatDate(dateStr)}`, "info");
    } else {
      await addShift({
        name: paintTemplate.name,
        type: paintTemplate.type,
        value: paintTemplate.value,
        location: paintTemplate.location,
        notes: paintTemplate.notes,
        date: dateStr,
        startTime: paintTemplate.startTime,
        endTime: paintTemplate.endTime,
        color: paintTemplate.color,
        isPaid: false,
      });
      showToast(`Aplicado em ${formatDate(dateStr)}`);
    }
  };

  const handleDeleteTemplate = (id: string) => {
    const performDelete = async () => {
      if (paintTemplate?.id === id) setPaintTemplate(null);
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

  const shareMonthText = async () => {
    const text = formatMonthScheduleText(shifts, currentMonth.getFullYear(), currentMonth.getMonth());
    try {
      await Share.share({ message: text });
    } catch {
      // Usuário cancelou o share sheet.
    }
  };

  const shareMonthIcs = async () => {
    try {
      const ics = buildMonthScheduleIcs(shifts, currentMonth.getFullYear(), currentMonth.getMonth());
      const filename = `escala-${currentYearMonth}.ics`;
      if (Platform.OS === "web") {
        const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
        showToast("Arquivo .ics baixado!");
      } else {
        const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
        const fileUri = `${dir}${filename}`;
        await FileSystem.writeAsStringAsync(fileUri, ics, { encoding: FileSystem.EncodingType.UTF8 });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: "text/calendar",
            dialogTitle: `Exportar Escala ${MONTHS[currentMonth.getMonth()]}`,
          });
        } else {
          Alert.alert("Indisponível", "O compartilhamento de arquivos não está disponível neste dispositivo.");
        }
      }
    } catch {
      Alert.alert("Erro", "Não foi possível gerar o arquivo .ics.");
    }
  };

  const syncMonthToDeviceCalendar = async () => {
    try {
      const res = await exportShiftsToDeviceCalendar(
        shifts,
        currentMonth.getFullYear(),
        currentMonth.getMonth(),
      );
      if (res.created === 0 && res.skipped === 0) {
        showToast("Nenhum plantão neste mês para sincronizar.", "info");
      } else if (res.created === 0) {
        showToast(`Todos os ${res.skipped} plantões já estavam na agenda (${res.calendarTitle}).`, "info");
      } else {
        const suffix = res.skipped > 0 ? ` (${res.skipped} já existiam)` : "";
        showToast(`${res.created} plantão(ões) sincronizados em ${res.calendarTitle}!${suffix}`);
      }
    } catch (err) {
      Alert.alert(
        "Agenda do celular",
        err instanceof Error ? err.message : "Não foi possível sincronizar com a agenda.",
      );
    }
  };

  const handleShareMonth = () => {
    const monthLabel = `${MONTHS[currentMonth.getMonth()]} ${currentMonth.getFullYear()}`;
    if (Platform.OS === "web") {
      void shareMonthIcs();
      return;
    }
    Alert.alert(
      `Compartilhar ${monthLabel}`,
      "Escolha como deseja enviar ou sincronizar sua escala:",
      [
        { text: "Texto (WhatsApp)", onPress: () => void shareMonthText() },
        { text: "Agenda do Celular", onPress: () => void syncMonthToDeviceCalendar() },
        { text: "Arquivo .ics", onPress: () => void shareMonthIcs() },
        ...(Platform.OS === "ios" ? [{ text: "Cancelar", style: "cancel" as const }] : []),
      ],
      { cancelable: true },
    );
  };

  const handleCreateSwapFromShift = (shift: Shift) => {
    setEditingShift(null);
    setSwapPreset({
      shiftName: shift.location ? `${shift.name} (${shift.location})` : shift.name,
      originalDate: shift.date,
      hours: shiftHours(shift.startTime, shift.endTime),
    });
    setSubTab("swaps");
  };

  const clearSwapPreset = useCallback(() => setSwapPreset(null), []);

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
                  onPress={() => {
                    if (tab.key !== "calendar" && paintTemplate) setPaintTemplate(null);
                    setSubTab(tab.key);
                  }}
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
              conflictDays={conflictDaysSet}
              paintTemplate={paintTemplate}
              onStopPaint={() => setPaintTemplate(null)}
              onShareMonth={handleShareMonth}
              onSelectDay={(d) => void handleCalendarDayPress(d)}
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
              allShifts={shifts}
              shiftTemplates={shiftTemplates}
              paintTemplate={paintTemplate}
              onStartPaint={(t) => {
                setPaintTemplate(t);
                showToast(`Modo pintar ativo com "${t.name}"`, "info");
              }}
              onStopPaint={() => setPaintTemplate(null)}
              onOpenTemplates={() => setIsTemplatesModalOpen(true)}
              onOpenRules={() => setIsRulesModalOpen(true)}
              onOpenImport={() => setIsImportOpen(true)}
              onOpenPhotoImport={() => setIsPhotoImportOpen(true)}
              onAddSingle={() => setIsNewModalOpen(true)}
              onApplyTemplate={handleApplyTemplateToDate}
              onTogglePaid={handleTogglePaid}
              onDeleteShift={handleDeleteShift}
              onEditShift={setEditingShift}
            />

            <ShiftMonthInsightsCard
              insights={monthInsightsData}
              monthLabel={MONTHS[currentMonth.getMonth()]!}
            />
          </>
        )}

        {subTab === "receivables" && (
          <ShiftReceivablesSection shifts={shifts} onReceive={setReceivingShifts} />
        )}

        {subTab === "swaps" && (
          <ShiftSwapsSection
            swaps={shiftSwaps}
            presetSwap={swapPreset}
            onClearPreset={clearSwapPreset}
            onAdd={addShiftSwap}
            onToggleSettle={settleShiftSwap}
            onRemove={removeShiftSwap}
          />
        )}
      </ScrollView>

      {subTab === "calendar" && !paintTemplate && (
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

      <ShiftPhotoImportModal
        visible={isPhotoImportOpen}
        targetYearMonth={currentYearMonth}
        shifts={shifts}
        onClose={() => setIsPhotoImportOpen(false)}
        onImport={async (items) => {
          for (const item of items) {
            await addShift(item);
          }
        }}
      />

      <ShiftReceiveModal
        shifts={receivingShifts}
        onClose={() => setReceivingShifts([])}
        onConfirm={handleConfirmReceive}
      />

      <ShiftEditModal
        shift={editingShift}
        allShifts={shifts}
        onClose={() => setEditingShift(null)}
        onSave={handleEditShift}
        onCreateSwap={handleCreateSwapFromShift}
      />

      <ShiftRulesModal
        visible={isRulesModalOpen}
        shiftRules={shiftRules}
        onClose={() => setIsRulesModalOpen(false)}
        onExtendRule={(id) => void handleExtendRule(id)}
        onDeleteRule={handleDeleteRule}
      />

      <ShiftTemplatesModal
        visible={isTemplatesModalOpen}
        shiftTemplates={shiftTemplates}
        onClose={() => setIsTemplatesModalOpen(false)}
        onNewTemplate={() => {
          setEditingTemplate(null);
          setIsNewTemplateModalOpen(true);
        }}
        onEditTemplate={(t) => {
          setIsTemplatesModalOpen(false);
          setEditingTemplate(t);
          setIsNewTemplateModalOpen(true);
        }}
        onDeleteTemplate={handleDeleteTemplate}
      />

      <NewShiftTemplateModal
        visible={isNewTemplateModalOpen}
        editing={editingTemplate}
        onClose={() => {
          setIsNewTemplateModalOpen(false);
          setEditingTemplate(null);
        }}
        onSave={addShiftTemplate}
        onUpdate={updateShiftTemplate}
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
