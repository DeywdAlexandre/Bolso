import React, { useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";

import { EmptyState } from "@/components/EmptyState";
import { LoanInstallmentsStrip } from "@/components/loans/LoanInstallmentsStrip";
import { LoanPaymentModal } from "@/components/loans/LoanPaymentModal";
import { useAppData } from "@/contexts/AppDataContext";
import { useSettings } from "@/contexts/SettingsContext";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, genId, toIsoDay, parseDecimalPtBr } from "@/lib/format";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { nextDue } from "@/lib/loanDue";
import {
  buildLoanChargeMessage,
  buildLoanReceiptMessage,
  sendWhatsAppOrShare,
} from "@/lib/loanMessages";
import { copyToClipboard } from "@/lib/native/clipboard";
import { OpenRouterError } from "@/lib/openrouter";
import { extractReceipt } from "@/lib/receiptAi";
import { pickReceiptFile, promptReceiptSource } from "@/lib/receiptPicker";
import { ReceiptParseError } from "@/lib/receiptPrompt";
import { generateLoanReport } from "@/lib/reports";
import { showToast } from "@/lib/toast";
import type { LoanPayment } from "@/lib/types";

export default function LoanDetailScreen() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    loans,
    loanPayments,
    addLoanPayment,
    removeLoanPayment,
    addTransactionRaw,
    removeLoan,
    loanContacts,
    categories,
    accounts,
  } = useAppData();

  const loan = useMemo(() => loans.find((l) => l.id === id), [loans, id]);
  const contact = useMemo(() => loanContacts.find((c) => c.id === loan?.contactId), [loanContacts, loan]);
  const payments = useMemo(
    () => loanPayments.filter((p) => p.loanId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [loanPayments, id],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [addToExtrat, setAddToExtrat] = useState(true);
  const [saving, setSaving] = useState(false);
  const [readingReceipt, setReadingReceipt] = useState(false);
  const { accountId, setAccountId, paymentMethod, setPaymentMethod } = useAccountChoice(true);
  const { apiKey, settings, updateSettings } = useSettings();

  const currentStatus = useMemo(() => {
    if (!loan) return null;
    const paidPrincipal = payments.reduce((s, p) => s + p.principalPaid, 0);
    const paidInterest = payments.reduce((s, p) => s + p.interestPaid, 0);
    const totalPaid = paidPrincipal + paidInterest;
    const remainingPrincipal = Math.max(0, loan.principalAmount - paidPrincipal);
    const currentMonthInterest = (remainingPrincipal * loan.interestRate) / 100;

    const due = nextDue(loan, payments, new Date());
    const nextDueDate = due ? due.dueDate : null;

    const isFixed = loan.type === "fixed_installments";
    const totalContracted = loan.principalAmount * (1 + loan.interestRate / 100);
    const installmentValue = isFixed ? totalContracted / (loan.installmentsCount || 1) : 0;
    const installmentsPaid = isFixed ? Math.floor(totalPaid / (installmentValue || 1)) : 0;

    return {
      paidPrincipal,
      paidInterest,
      totalPaid,
      remainingPrincipal,
      currentMonthInterest,
      totalRemaining: Math.max(
        0,
        isFixed ? totalContracted - totalPaid : remainingPrincipal + currentMonthInterest,
      ),
      nextDue: nextDueDate,
      isOverdue: due?.status === "overdue",
      isFixed,
      totalContracted,
      installmentValue,
      installmentsPaid,
    };
  }, [loan, payments]);

  if (!loan || !currentStatus) return null;

  const handleSendCharge = () => {
    if (!contact) return;
    const msg = buildLoanChargeMessage({
      contact,
      loan,
      totalPaid: currentStatus.totalPaid,
      totalRemaining: currentStatus.totalRemaining,
      nextDueDate: currentStatus.nextDue,
      pixKey: settings.pixKey,
    });
    void sendWhatsAppOrShare(contact.phone, msg);
  };

  const handleSendReceipt = (payment: Pick<LoanPayment, "amount" | "date">, remainingAfter?: number) => {
    if (!contact) return;
    const msg = buildLoanReceiptMessage({
      contact,
      loan,
      payment,
      remainingAfter: remainingAfter ?? currentStatus.totalRemaining,
    });
    void sendWhatsAppOrShare(contact.phone, msg);
  };

  const handleScanPaymentReceipt = () => {
    if (readingReceipt) return;
    if (!apiKey) {
      Alert.alert(
        "IA não configurada",
        "Configure sua chave do OpenRouter em Ajustes para ler comprovantes Pix automaticamente.",
      );
      return;
    }
    promptReceiptSource((source) => {
      void (async () => {
        setReadingReceipt(true);
        try {
          const file = await pickReceiptFile(source);
          if (!file) return;
          const extracted = await extractReceipt({
            apiKey,
            model: settings.model,
            file,
            categories,
            accounts,
          });
          if (extracted.amount > 0) {
            setPayAmount(extracted.amount.toFixed(2).replace(".", ","));
            if (extracted.accountId) setAccountId(extracted.accountId);
            if (extracted.paymentMethod && extracted.paymentMethod !== "credit") {
              setPaymentMethod(extracted.paymentMethod);
            }
            showToast("Comprovante lido! Confira o valor e confirme.");
          } else {
            showToast("Não foi possível identificar o valor no comprovante.", "info");
          }
        } catch (err) {
          const msg =
            err instanceof ReceiptParseError || err instanceof OpenRouterError
              ? err.message
              : "Não foi possível ler o comprovante. Tente outra imagem ou PDF.";
          Alert.alert("Leitura de comprovante", msg);
        } finally {
          setReadingReceipt(false);
        }
      })();
    });
  };

  const handleRegisterPayment = async () => {
    const val = parseDecimalPtBr(payAmount);
    if (val <= 0 || saving) return;

    setSaving(true);
    try {
      const interestToPay = Math.min(val, currentStatus.currentMonthInterest);
      const principalToPay = val - interestToPay;
      const transactionId = genId();
      const nowIso = new Date().toISOString();

      if (addToExtrat) {
        const isLend = loan.direction === "lend";
        await addTransactionRaw({
          id: transactionId,
          type: isLend ? "income" : "expense",
          amount: val,
          categoryId: isLend ? "cat_loan_income" : "cat_loan_expense",
          date: toIsoDay(new Date()),
          description: `${isLend ? "Recebimento" : "Pagamento"}: ${loan.description}`,
          accountId,
          paymentMethod,
          createdAt: nowIso,
        });
      }

      if (addToExtrat && accountId) updateSettings({ lastAccountId: accountId });

      await addLoanPayment({
        loanId: loan.id,
        amount: val,
        interestPaid: interestToPay,
        principalPaid: principalToPay,
        date: nowIso,
        isMainExtratEntry: addToExtrat,
        transactionId: addToExtrat ? transactionId : undefined,
      });

      const remainingAfter = Math.max(0, currentStatus.totalRemaining - val);
      setModalOpen(false);
      setPayAmount("");
      showToast("Movimentação registrada!");

      if (contact && Platform.OS !== "web") {
        Alert.alert(
          "Enviar recibo?",
          `Deseja enviar o comprovante de ${formatCurrency(val)} para ${contact.name} no WhatsApp?`,
          [
            { text: "Agora não", style: "cancel" },
            {
              text: "Enviar Recibo",
              onPress: () => handleSendReceipt({ amount: val, date: nowIso }, remainingAfter),
            },
          ],
          { cancelable: true },
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLoan = () => {
    const confirmMsg = "Isso vai apagar o empréstimo e todo o histórico de pagamentos vinculados a ele. Tem certeza?";
    if (Platform.OS === "web") {
      if (window.confirm(confirmMsg)) {
        removeLoan(loan.id).then(() => router.back());
      }
    } else {
      Alert.alert("Excluir Empréstimo", confirmMsg, [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir",
          style: "destructive",
          onPress: async () => {
            await removeLoan(loan.id);
            router.back();
          },
        },
      ]);
    }
  };

  const handleDeletePayment = (paymentId: string) => {
    const confirmMsg =
      "Deseja excluir este registro? Isso reverterá o saldo do empréstimo e também removerá o lançamento do extrato principal (se houver).";
    if (Platform.OS === "web") {
      if (window.confirm(confirmMsg)) removeLoanPayment(paymentId);
    } else {
      Alert.alert("Excluir Registro", confirmMsg, [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: () => removeLoanPayment(paymentId) },
      ]);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Detalhes",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerLeft: () => (
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/loans"))}
              hitSlop={12}
              style={{ marginLeft: -10, padding: 8 }}
            >
              <Feather name="arrow-left" size={24} color={colors.foreground} />
            </Pressable>
          ),
          headerRight: () => (
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable
                onPress={() => {
                  if (loan && contact) generateLoanReport(loan, contact, payments);
                }}
                hitSlop={8}
                style={{ padding: 6 }}
              >
                <Feather name="printer" size={18} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => router.push({ pathname: "/loans/new", params: { id: loan.id, contactId: loan.contactId } })}
                hitSlop={8}
                style={{ padding: 6 }}
              >
                <Feather name="edit-2" size={18} color={colors.foreground} />
              </Pressable>
              <Pressable onPress={handleDeleteLoan} hitSlop={8} style={{ padding: 6 }}>
                <Feather name="trash-2" size={18} color={colors.destructive} />
              </Pressable>
            </View>
          ),
        }}
      />

      <ScrollView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.content}>
          <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.summaryHeader}>
              <View style={[styles.iconBox, { backgroundColor: loan.direction === "lend" ? colors.income + "15" : colors.expense + "15" }]}>
                <Feather
                  name={loan.direction === "lend" ? "arrow-up-right" : "arrow-down-left"}
                  size={24}
                  color={loan.direction === "lend" ? colors.income : colors.expense}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.loanDesc, { color: colors.foreground }]}>{loan.description}</Text>
                <Text style={[styles.loanMeta, { color: colors.mutedForeground }]}>
                  {loan.direction === "lend" ? "Você emprestou" : "Você pegou emprestado"}
                  {contact ? ` · ${contact.name}` : ""}
                </Text>
              </View>
            </View>

            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Principal Restante</Text>
                <Text style={[styles.statValue, { color: colors.foreground }]}>
                  {formatCurrency(currentStatus.remainingPrincipal)}
                </Text>
              </View>
              <View style={styles.statItem}>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
                  {currentStatus.isOverdue ? "Vencido em" : "Vencimento"}
                </Text>
                <Text style={[styles.statValue, { color: currentStatus.isOverdue ? colors.destructive : colors.primary }]}>
                  {currentStatus.nextDue ? formatDate(currentStatus.nextDue) : "—"}
                </Text>
              </View>
            </View>

            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Juros do Mês ({loan.interestRate}%)</Text>
                <Text style={[styles.statValue, { color: colors.accent }]}>
                  {formatCurrency(currentStatus.currentMonthInterest)}
                </Text>
              </View>
            </View>

            <View style={[styles.totalBox, { backgroundColor: colors.muted }]}>
              <Text style={[styles.totalLabel, { color: colors.mutedForeground }]}>
                {currentStatus.isFixed ? "Saldo Restante Total" : "Expectativa Total Próximo Mês"}
              </Text>
              <Text style={[styles.totalValue, { color: colors.foreground }]}>
                {formatCurrency(currentStatus.totalRemaining)}
              </Text>
            </View>
          </View>

          {currentStatus.isFixed && (
            <LoanInstallmentsStrip
              startDate={loan.startDate}
              installmentsCount={loan.installmentsCount || 0}
              installmentsPaid={currentStatus.installmentsPaid}
              installmentValue={currentStatus.installmentValue}
            />
          )}

          {contact && (
            <View style={styles.quickActionsRow}>
              <Pressable
                onPress={handleSendCharge}
                style={({ pressed }) => [
                  styles.quickActionBtn,
                  {
                    backgroundColor: colors.income + "18",
                    borderColor: colors.income + "44",
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Feather name="message-circle" size={16} color={colors.income} />
                <Text style={[styles.quickActionText, { color: colors.income }]}>
                  {loan.direction === "lend" ? "Cobrar WhatsApp" : "Resumo WhatsApp"}
                </Text>
              </Pressable>

              {loan.direction === "lend" && settings.pixKey ? (
                <Pressable
                  onPress={() => void copyToClipboard(settings.pixKey!, "Chave Pix copiada!")}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Feather name="copy" size={15} color={colors.primary} />
                  <Text style={[styles.quickActionText, { color: colors.foreground }]}>
                    Copiar Pix
                  </Text>
                </Pressable>
              ) : currentStatus.totalRemaining > 0.01 ? (
                <Pressable
                  onPress={() => {
                    setPayAmount(currentStatus.totalRemaining.toFixed(2).replace(".", ","));
                    setModalOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.quickActionBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Feather name="check-circle" size={15} color={colors.primary} />
                  <Text style={[styles.quickActionText, { color: colors.foreground }]}>
                    Quitar tudo
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}

          <Pressable
            onPress={() => setModalOpen(true)}
            style={({ pressed }) => [
              styles.payBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Feather name="dollar-sign" size={20} color={colors.primaryForeground} />
            <Text style={[styles.payBtnText, { color: colors.primaryForeground }]}>
              {loan.direction === "lend" ? "Registrar Recebimento" : "Registrar Pagamento"}
            </Text>
          </Pressable>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Histórico de Movimentações</Text>
            {payments.length === 0 ? (
              <EmptyState
                icon="clock"
                title="Sem movimentações"
                description="Os pagamentos registrados aparecerão aqui."
              />
            ) : (
              payments.map((p) => (
                <View key={p.id} style={[styles.paymentCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.paymentInfo}>
                    <Text style={[styles.paymentDate, { color: colors.mutedForeground }]}>{formatDate(p.date)}</Text>
                    <Text style={[styles.paymentAmount, { color: colors.foreground }]}>{formatCurrency(p.amount)}</Text>
                  </View>
                  <View style={styles.paymentDetails}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <View style={{ alignItems: "flex-end", gap: 2, marginRight: 4 }}>
                        <Text style={[styles.paymentDetailText, { color: colors.mutedForeground }]}>
                          Juros: <Text style={{ color: colors.accent }}>{formatCurrency(p.interestPaid)}</Text>
                        </Text>
                        <Text style={[styles.paymentDetailText, { color: colors.mutedForeground }]}>
                          Principal: <Text style={{ color: colors.income }}>{formatCurrency(p.principalPaid)}</Text>
                        </Text>
                      </View>
                      {contact && (
                        <Pressable
                          onPress={() => handleSendReceipt(p)}
                          hitSlop={6}
                          style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1, padding: 8 }]}
                        >
                          <Feather name="send" size={16} color={colors.primary} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => handleDeletePayment(p.id)}
                        hitSlop={6}
                        style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1, padding: 8 }]}
                      >
                        <Feather name="trash-2" size={16} color={colors.destructive} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>

        <LoanPaymentModal
          visible={modalOpen}
          direction={loan.direction}
          currentMonthInterest={currentStatus.currentMonthInterest}
          totalRemaining={currentStatus.totalRemaining}
          payAmount={payAmount}
          onChangePayAmount={setPayAmount}
          addToExtrat={addToExtrat}
          onChangeAddToExtrat={setAddToExtrat}
          accountId={accountId}
          onAccountChange={setAccountId}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={setPaymentMethod}
          saving={saving}
          readingReceipt={readingReceipt}
          onScanReceipt={handleScanPaymentReceipt}
          onClose={() => setModalOpen(false)}
          onConfirm={handleRegisterPayment}
        />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 20 },
  summaryCard: { padding: 20, borderRadius: 24, borderWidth: 1, gap: 20 },
  summaryHeader: { flexDirection: "row", alignItems: "center", gap: 16 },
  iconBox: { width: 50, height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  loanDesc: { fontSize: 18, fontFamily: "Inter_700Bold" },
  loanMeta: { fontSize: 13, fontFamily: "Inter_500Medium" },
  statsGrid: { flexDirection: "row", gap: 20 },
  statItem: { flex: 1, gap: 4 },
  statLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  statValue: { fontSize: 18, fontFamily: "Inter_700Bold" },
  totalBox: { padding: 16, borderRadius: 16, alignItems: "center", gap: 4 },
  totalLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  totalValue: { fontSize: 24, fontFamily: "Inter_700Bold" },
  quickActionsRow: { flexDirection: "row", gap: 10 },
  quickActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  quickActionText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  payBtn: { height: 56, borderRadius: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  payBtnText: { fontSize: 16, fontFamily: "Inter_700Bold" },
  section: { gap: 16, marginTop: 10 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  paymentCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  paymentInfo: { gap: 2 },
  paymentDate: { fontSize: 11, fontFamily: "Inter_500Medium" },
  paymentAmount: { fontSize: 16, fontFamily: "Inter_700Bold" },
  paymentDetails: { alignItems: "flex-end", gap: 2 },
  paymentDetailText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
});
