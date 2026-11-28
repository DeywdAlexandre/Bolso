import React, { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { AmountInput } from "@/components/AmountInput";
import { CategoryPicker } from "@/components/CategoryPicker";
import { CodeScannerModal } from "@/components/CodeScannerModal";
import { useAppData } from "@/contexts/AppDataContext";
import { useColors } from "@/hooks/useColors";
import { parseScannedOrPastedCode, type ParsedCodeResult } from "@/lib/codeParser";
import { formatDate, normalizeDateToNoonIso, todayIso } from "@/lib/format";
import { AccountMethodFields } from "@/components/accounts/AccountMethodFields";
import { InstallmentsField, totalFromInput, type InstallmentMode } from "@/components/accounts/InstallmentsField";
import { useSettings } from "@/contexts/SettingsContext";
import { preselectedAccountId } from "@/lib/accounts";
import { readClipboardText } from "@/lib/native/clipboard";
import { OpenRouterError } from "@/lib/openrouter";
import { extractReceipt } from "@/lib/receiptAi";
import { pickReceiptFile, promptReceiptSource } from "@/lib/receiptPicker";
import { ReceiptParseError } from "@/lib/receiptPrompt";
import { showToast } from "@/lib/toast";
import type { PaymentMethod, TransactionType } from "@/lib/types";

type Initial = {
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  description: string;
  date: string;
  accountId: string;
  paymentMethod: PaymentMethod;
};

type Props = {
  initial?: Partial<Initial>;
  /** Lançamento novo: conta e forma de pagamento vêm pré-selecionadas com a última escolha. */
  rememberLast?: boolean;
  /** Conta pré-escolhida (ex.: "Nova compra no cartão"); vale mais que a última usada. */
  presetAccountId?: string;
  submitLabel: string;
  onSubmit: (values: {
    type: TransactionType;
    amount: number;
    categoryId: string;
    description: string;
    date: string;
    accountId?: string;
    paymentMethod?: PaymentMethod;
    /** Compra parcelada no cartão (só em lançamento novo): `amount` já vem como valor total. */
    installments?: number;
  }) => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
};

export function TransactionForm({ initial, rememberLast, presetAccountId, submitLabel, onSubmit, onDelete }: Props) {
  const colors = useColors();
  const { categories, accounts } = useAppData();
  const { apiKey, settings, updateSettings } = useSettings();

  const [type, setType] = useState<TransactionType>(initial?.type ?? "expense");
  const [amount, setAmount] = useState<number>(initial?.amount ?? 0);
  const [categoryId, setCategoryId] = useState<string | null>(initial?.categoryId ?? null);
  const [description, setDescription] = useState<string>(initial?.description ?? "");
  const [date, setDate] = useState<string>(initial?.date ?? todayIso());
  const [accountId, setAccountId] = useState<string | undefined>(
    rememberLast
      ? preselectedAccountId(accounts, presetAccountId ?? settings.lastAccountId, settings.defaultAccountId)
      : initial?.accountId,
  );
  const [installments, setInstallments] = useState(1);
  const [installmentMode, setInstallmentMode] = useState<InstallmentMode>("total");
  const isCard = accounts.find((a) => a.id === accountId)?.kind === "card";
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | undefined>(
    rememberLast ? settings.lastPaymentMethod : initial?.paymentMethod,
  );
  const [readingReceipt, setReadingReceipt] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const filteredCats = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);

  const applyParsedCode = (parsed: ParsedCodeResult) => {
    setType("expense");
    if (categoryId) {
      const current = categories.find((c) => c.id === categoryId);
      if (current && current.type !== "expense") setCategoryId(null);
    }
    if (parsed.amount && parsed.amount > 0) {
      setAmount(parsed.amount);
    }
    if (parsed.description) {
      setDescription(parsed.description);
    }
    if (parsed.dueDate) {
      setDate(normalizeDateToNoonIso(parsed.dueDate));
    }
    setPaymentMethod(parsed.paymentMethod);
    const kindLabel =
      parsed.kind === "pix" ? "Pix" : parsed.kind === "boleto" ? "Boleto" : "Cupom NFC-e";
    showToast(
      parsed.amount
        ? `${kindLabel} preenchido! Confira os dados e toque em Salvar.`
        : `${kindLabel} reconhecido! Informe o valor e toque em Salvar.`,
    );
  };

  const handlePasteCode = async () => {
    const text = await readClipboardText();
    if (!text.trim()) {
      showToast("Área de transferência vazia.", "info");
      return;
    }
    const parsed = parseScannedOrPastedCode(text);
    if (!parsed) {
      showToast("Nenhum Pix Copia e Cola ou linha digitável de boleto reconhecido.", "info");
      return;
    }
    applyParsedCode(parsed);
  };

  const handleReadReceipt = () => {
    if (readingReceipt) return;
    if (!apiKey) {
      Alert.alert(
        "IA não configurada",
        "Configure sua chave do OpenRouter em Ajustes para ler comprovantes automaticamente.",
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
          setType(extracted.type);
          setAmount(extracted.amount);
          if (extracted.categoryId) {
            setCategoryId(extracted.categoryId);
          } else if (extracted.type !== type) {
            setCategoryId(null);
          }
          if (extracted.description) setDescription(extracted.description);
          setDate(normalizeDateToNoonIso(extracted.date));
          const matchedAcc = extracted.accountId
            ? accounts.find((a) => a.id === extracted.accountId)
            : accounts.find((a) => a.id === accountId);
          if (extracted.accountId) setAccountId(extracted.accountId);
          if (extracted.paymentMethod) {
            setPaymentMethod(extracted.paymentMethod);
          }
          if (
            matchedAcc?.kind === "card" &&
            extracted.type === "expense" &&
            extracted.installments &&
            extracted.installments > 1
          ) {
            setInstallments(extracted.installments);
            setInstallmentMode("total");
          } else {
            setInstallments(1);
          }
          showToast("Comprovante lido! Confira os campos e toque em Salvar.");
        } catch (err) {
          const msg =
            err instanceof ReceiptParseError || err instanceof OpenRouterError
              ? err.message
              : "Não foi possível ler o comprovante. Tente outra foto ou PDF.";
          Alert.alert("Leitura de comprovante", msg);
        } finally {
          setReadingReceipt(false);
        }
      })();
    });
  };

  const handleSubmit = async () => {
    if (amount <= 0) {
      Alert.alert("Valor inválido", "Informe um valor maior que zero.");
      return;
    }
    const cat = categoryId ?? filteredCats[0]?.id;
    if (!cat) {
      Alert.alert("Categoria", "Selecione uma categoria.");
      return;
    }
    if (rememberLast) {
      await updateSettings({
        lastAccountId: accountId ?? settings.lastAccountId,
        lastPaymentMethod: isCard ? settings.lastPaymentMethod : paymentMethod ?? settings.lastPaymentMethod,
      });
    }
    const count = rememberLast && isCard && type === "expense" ? installments : 1;
    await onSubmit({
      type,
      amount: count > 1 ? totalFromInput(amount, count, installmentMode) : amount,
      installments: count > 1 ? count : undefined,
      categoryId: cat,
      description: description.trim(),
      date,
      accountId,
      paymentMethod: isCard ? "credit" : paymentMethod === "credit" ? undefined : paymentMethod,
    });
  };

  const shiftDate = (days: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    setDate(d.toISOString());
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {rememberLast ? (
        <View style={{ gap: 10 }}>
          <Pressable
            onPress={handleReadReceipt}
            disabled={readingReceipt}
            style={({ pressed }) => [
              styles.receiptBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.primary + "55",
                opacity: pressed || readingReceipt ? 0.75 : 1,
              },
            ]}
          >
            <View style={[styles.receiptIcon, { backgroundColor: colors.primary + "1F" }]}>
              {readingReceipt ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Feather name="camera" size={16} color={colors.primary} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.receiptTitle, { color: colors.foreground }]}>
                {readingReceipt ? "Lendo comprovante..." : "Ler comprovante (foto / PDF)"}
              </Text>
              <Text style={[styles.receiptHint, { color: colors.mutedForeground }]}>
                Pix, cupom fiscal ou boleto — preenche os campos para você conferir
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
          </Pressable>

          <View style={styles.quickScanRow}>
            {Platform.OS !== "web" && (
              <Pressable
                onPress={() => setScannerOpen(true)}
                style={({ pressed }) => [
                  styles.quickScanBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Feather name="maximize" size={15} color={colors.primary} />
                <Text style={[styles.quickScanText, { color: colors.foreground }]}>
                  Escanear QR / Boleto
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => void handlePasteCode()}
              style={({ pressed }) => [
                styles.quickScanBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Feather name="clipboard" size={15} color={colors.primary} />
              <Text style={[styles.quickScanText, { color: colors.foreground }]}>
                Colar Pix / Boleto
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={[styles.toggle, { backgroundColor: colors.muted }]}>
        {(["expense", "income"] as TransactionType[]).map((t) => {
          const active = type === t;
          const color = t === "income" ? colors.income : colors.expense;
          return (
            <Pressable
              key={t}
              onPress={() => {
                setType(t);
                if (categoryId) {
                  const cat = categories.find((c) => c.id === categoryId);
                  if (!cat || cat.type !== t) setCategoryId(null);
                }
              }}
              style={[
                styles.toggleBtn,
                {
                  backgroundColor: active ? colors.background : "transparent",
                },
              ]}
            >
              <Feather
                name={t === "income" ? "arrow-down-left" : "arrow-up-right"}
                size={14}
                color={active ? color : colors.mutedForeground}
              />
              <Text
                style={{
                  color: active ? color : colors.mutedForeground,
                  fontFamily: active ? "Inter_700Bold" : "Inter_500Medium",
                  fontSize: 13,
                }}
              >
                {t === "income" ? "Entrada" : "Gasto"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.amountWrap}>
        <AmountInput value={amount} onChange={setAmount} type={type} />
      </View>

      <Field label="Categoria">
        <View style={{ marginHorizontal: -20 }}>
          <CategoryPicker
            categories={filteredCats}
            selectedId={categoryId}
            onSelect={setCategoryId}
          />
        </View>
      </Field>

      <AccountMethodFields
        accountId={accountId}
        onAccountChange={setAccountId}
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
      />

      {rememberLast && isCard && type === "expense" && (
        <InstallmentsField
          count={installments}
          onCountChange={setInstallments}
          mode={installmentMode}
          onModeChange={setInstallmentMode}
          amount={amount}
        />
      )}

      <Field label="Descrição">
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Ex: almoço, mercado, salário"
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.input,
            { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border },
          ]}
        />
      </Field>

      <Field label="Data">
        <View style={[styles.dateRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable onPress={() => shiftDate(-1)} hitSlop={8} style={styles.dateBtn}>
            <Feather name="chevron-left" size={20} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.dateLabel, { color: colors.foreground }]}>{formatDate(date)}</Text>
          <Pressable onPress={() => shiftDate(1)} hitSlop={8} style={styles.dateBtn}>
            <Feather name="chevron-right" size={20} color={colors.foreground} />
          </Pressable>
        </View>
        <View style={styles.quickDates}>
          {[
            { label: "Hoje", offset: 0 },
            { label: "Ontem", offset: -1 },
          ].map((q) => (
            <Pressable
              key={q.label}
              onPress={() => {
                const d = new Date();
                d.setDate(d.getDate() + q.offset);
                d.setHours(12, 0, 0, 0);
                setDate(d.toISOString());
              }}
              style={[styles.quickBtn, { backgroundColor: colors.muted }]}
            >
              <Text style={{ color: colors.foreground, fontFamily: "Inter_500Medium", fontSize: 12 }}>
                {q.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Field>

      <Pressable
        onPress={handleSubmit}
        style={({ pressed }) => [
          styles.submit,
          { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[styles.submitText, { color: colors.primaryForeground }]}>{submitLabel}</Text>
      </Pressable>

      {onDelete ? (
        <Pressable
          onPress={async () => {
            if (Platform.OS === "web") {
              await onDelete();
              return;
            }
            Alert.alert("Excluir", "Tem certeza que deseja excluir esta transação?", [
              { text: "Cancelar", style: "cancel" },
              { text: "Excluir", style: "destructive", onPress: () => void onDelete() },
            ]);
          }}
          style={({ pressed }) => [styles.delete, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Feather name="trash-2" size={16} color={colors.destructive} />
          <Text style={[styles.deleteText, { color: colors.destructive }]}>Excluir</Text>
        </Pressable>
      ) : null}
      <CodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={applyParsedCode}
      />
    </ScrollView>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingBottom: 60,
    gap: 16,
  },
  receiptBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  receiptIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  receiptTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  receiptHint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  quickScanRow: {
    flexDirection: "row",
    gap: 10,
  },
  quickScanBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickScanText: {
    fontSize: 12.5,
    fontFamily: "Inter_600SemiBold",
  },
  toggle: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 12,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  amountWrap: {
    paddingVertical: 12,
  },
  field: {
    gap: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  dateBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  dateLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  quickDates: {
    flexDirection: "row",
    gap: 8,
  },
  quickBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  submit: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 8,
  },
  submitText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  delete: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  deleteText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
