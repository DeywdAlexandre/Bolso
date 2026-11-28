import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { useAppData } from "@/contexts/AppDataContext";
import { useSettings } from "@/contexts/SettingsContext";
import { AI_TOOLS, buildSystemPrompt, buildToolHandlers, executeToolCall, type ToolDeps } from "@/lib/aiTools";
import { paymentMethodLabel } from "@/lib/accounts";
import { formatCurrency, formatDate, genId } from "@/lib/format";
import { chatCompletion, OpenRouterError } from "@/lib/openrouter";
import { extractReceipt, type ReceiptFile } from "@/lib/receiptAi";
import { ReceiptParseError } from "@/lib/receiptPrompt";
import { loadJson, saveJson, STORAGE_KEYS } from "@/lib/storage";
import type { ChatMessage, Settings } from "@/lib/types";

type ChatContextValue = {
  messages: ChatMessage[];
  sending: boolean;
  isOpen: boolean;
  unread: number;
  open: () => void;
  close: () => void;
  send: (text: string) => Promise<void>;
  sendWithReceipt: (file: ReceiptFile, caption?: string) => Promise<void>;
  clear: () => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);

const MAX_HISTORY = 50;
const MAX_TOOL_ROUNDS = 5;

type AppData = ReturnType<typeof useAppData>;

function toToolDeps(data: AppData, settings: Pick<Settings, "defaultAccountId" | "pixKey">): ToolDeps {
  return {
    accounts: data.accounts,
    balances: data.balances,
    addAccount: data.addAccount,
    correctAccountBalance: data.correctAccountBalance,
    addTransfer: data.addTransfer,
    transfers: data.transfers,
    cardImports: data.cardImports,
    defaultAccountId: settings.defaultAccountId,
    pixKey: settings.pixKey,
    transactions: data.transactions,
    categories: data.categories,
    addCategory: data.addCategory,
    recurring: data.recurring,
    addTransactionRaw: data.addTransactionRaw,
    addTransaction: data.addTransaction,
    updateTransaction: data.updateTransaction,
    removeTransaction: data.removeTransaction,
    addRecurring: data.addRecurringRaw,
    updateRecurring: data.updateRecurring,
    removeRecurring: data.removeRecurring,
    applyRecurring: data.applyRecurring,
    loanContacts: data.loanContacts,
    loans: data.loans,
    loanPayments: data.loanPayments,
    addLoanContact: data.addLoanContact,
    addLoan: data.addLoan,
    addLoanPayment: data.addLoanPayment,
    vehicles: data.vehicles,
    fuelings: data.fuelings,
    oilChanges: data.oilChanges,
    vehicleReminders: data.vehicleReminders,
    addVehicle: data.addVehicle,
    addFueling: data.addFueling,
    addOilChange: data.addOilChange,
    addVehicleReminder: data.addVehicleReminder,
    updateVehicleReminder: data.updateVehicleReminder,
    goals: data.goals,
    goalDeposits: data.goalDeposits,
    addGoal: data.addGoal,
    updateGoal: data.updateGoal,
    removeGoal: data.removeGoal,
    addGoalDeposit: data.addGoalDeposit,
    vehicleExpenses: data.vehicleExpenses,
    addVehicleExpense: data.addVehicleExpense,
    shifts: data.shifts,
    shiftRules: data.shiftRules,
    shiftTemplates: data.shiftTemplates,
    shiftSwaps: data.shiftSwaps,
    addShift: data.addShift,
    updateShift: data.updateShift,
    removeShift: data.removeShift,
    addShiftRule: data.addShiftRule,
    removeShiftRule: data.removeShiftRule,
    generateShiftsFromRule: data.generateShiftsFromRule,
    addShiftSwap: data.addShiftSwap,
    settleShiftSwap: data.settleShiftSwap,
    budgets: data.budgets,
    upsertBudget: data.upsertBudget,
    removeBudget: data.removeBudget,
  };
}

// O corte do histórico pode deixar uma resposta de ferramenta (ou a chamada
// que a originou) no início, sem o par correspondente, e a API rejeita isso.
// Começar sempre numa mensagem do usuário evita o problema.
function trimToFirstUserMessage(list: ChatMessage[]): ChatMessage[] {
  const first = list.findIndex((m) => m.role === "user");
  return first === -1 ? [] : list.slice(first);
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { settings, apiKey } = useSettings();
  const data = useAppData();
  // Sempre o estado mais recente, para que cada rodada de ferramentas enxergue
  // o que a rodada anterior acabou de gravar.
  const dataRef = useRef(data);
  dataRef.current = data;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadJson<ChatMessage[]>(STORAGE_KEYS.chat, []);
      if (cancelled) return;
      setMessages(trimToFirstUserMessage(stored));
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void saveJson(STORAGE_KEYS.chat, trimToFirstUserMessage(messages.slice(-MAX_HISTORY)));
  }, [messages, hydrated]);

  const open = useCallback(() => {
    setIsOpen(true);
    setUnread(0);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);

  const clear = useCallback(async () => {
    setMessages([]);
    await saveJson(STORAGE_KEYS.chat, []);
  }, []);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;

      const userMsg: ChatMessage = {
        id: genId(),
        role: "user",
        content: trimmed,
        createdAt: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);

      if (!apiKey) {
        const errMsg: ChatMessage = {
          id: genId(),
          role: "assistant",
          content:
            "Você precisa configurar a chave do OpenRouter nas Configurações antes de conversar comigo.",
          createdAt: Date.now(),
        };
        setMessages((prev) => [...prev, errMsg]);
        if (!isOpen) setUnread((u) => u + 1);
        return;
      }

      setSending(true);

      const systemMsg: ChatMessage = {
        id: "system",
        role: "system",
        content: buildSystemPrompt({
          now: new Date(),
          userName: dataRef.current.userName,
          hasPixKey: !!settingsRef.current.pixKey?.trim(),
        }),
        createdAt: 0,
      };

      let conversation: ChatMessage[] = [systemMsg, ...trimToFirstUserMessage(messages.slice(-MAX_HISTORY)), userMsg];

      try {
        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const result = await chatCompletion({
            apiKey,
            model: settings.model,
            messages: conversation,
            tools: AI_TOOLS,
          });

          const toolCalls = result.toolCalls ?? [];

          if (toolCalls.length === 0) {
            const assistantMsg: ChatMessage = {
              id: genId(),
              role: "assistant",
              content: result.content || "...",
              createdAt: Date.now(),
            };
            setMessages((prev) => [...prev, assistantMsg]);
            if (!isOpen) setUnread((u) => u + 1);
            break;
          }

          const assistantToolMsg: ChatMessage = {
            id: genId(),
            role: "assistant",
            content: result.content || "",
            toolCalls,
            createdAt: Date.now(),
          };
          setMessages((prev) => [...prev, assistantToolMsg]);
          conversation = [...conversation, assistantToolMsg];

          const handlers = buildToolHandlers(toToolDeps(dataRef.current, settingsRef.current));
          const toolResults: ChatMessage[] = [];
          for (const call of toolCalls) {
            const out = await executeToolCall(call.function.name, call.function.arguments, handlers);
            const toolMsg: ChatMessage = {
              id: genId(),
              role: "tool",
              content: JSON.stringify(out),
              toolCallId: call.id,
              name: call.function.name,
              createdAt: Date.now(),
            };
            toolResults.push(toolMsg);
          }
          setMessages((prev) => [...prev, ...toolResults]);
          conversation = [...conversation, ...toolResults];

          if (round === MAX_TOOL_ROUNDS - 1) {
            const final: ChatMessage = {
              id: genId(),
              role: "assistant",
              content: "Operações concluídas.",
              createdAt: Date.now(),
            };
            setMessages((prev) => [...prev, final]);
            if (!isOpen) setUnread((u) => u + 1);
          }
        }
      } catch (err) {
        const errorText =
          err instanceof OpenRouterError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Erro desconhecido.";
        const errMsg: ChatMessage = {
          id: genId(),
          role: "assistant",
          content: `Não consegui responder: ${errorText}`,
          createdAt: Date.now(),
        };
        setMessages((prev) => [...prev, errMsg]);
        if (!isOpen) setUnread((u) => u + 1);
      } finally {
        setSending(false);
      }
    },
    [apiKey, isOpen, messages, sending, settings.model],
  );

  const sendWithReceipt = useCallback(
    async (file: ReceiptFile, caption?: string) => {
      if (sending) return;
      const trimmed = caption?.trim() ?? "";
      const userMsg: ChatMessage = {
        id: genId(),
        role: "user",
        content: trimmed
          ? `Comprovante (${file.filename}): ${trimmed}`
          : `Comprovante enviado (${file.filename})`,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);

      if (!apiKey) {
        setMessages((prev) => [
          ...prev,
          {
            id: genId(),
            role: "assistant",
            content:
              "Você precisa configurar a chave do OpenRouter nas Configurações antes de enviar comprovantes.",
            createdAt: Date.now(),
          },
        ]);
        return;
      }

      setSending(true);
      try {
        const extracted = await extractReceipt({
          apiKey,
          model: settingsRef.current.model,
          file,
          categories: dataRef.current.categories,
          accounts: dataRef.current.accounts,
          hint: trimmed || undefined,
        });

        const fallbackCategory =
          extracted.categoryName ??
          dataRef.current.categories.find((c) => c.type === extracted.type)?.name ??
          "Outros";

        const handlers = buildToolHandlers(
          toToolDeps(dataRef.current, settingsRef.current),
        );

        let result = await handlers.addTransaction({
          type: extracted.type,
          amount: extracted.amount,
          category: fallbackCategory,
          description: extracted.description,
          date: extracted.date,
          account: extracted.accountName,
          paymentMethod: extracted.paymentMethod,
          installments: extracted.installments > 1 ? extracted.installments : undefined,
        });

        // Se o comprovante indicou parcelas mas a conta não é cartão, lança à vista para não bloquear o usuário
        if (!result.ok && extracted.installments > 1) {
          result = await handlers.addTransaction({
            type: extracted.type,
            amount: extracted.amount,
            category: fallbackCategory,
            description: extracted.description,
            date: extracted.date,
            account: extracted.accountName,
            paymentMethod: extracted.paymentMethod,
          });
        }

        if (!result.ok) {
          setMessages((prev) => [
            ...prev,
            {
              id: genId(),
              role: "assistant",
              content: `Li o comprovante (${extracted.description} · ${formatCurrency(extracted.amount)}), mas não consegui lançar: ${result.error}`,
              createdAt: Date.now(),
            },
          ]);
          return;
        }

        const methodLabel = paymentMethodLabel(extracted.paymentMethod);
        const accLabel = result.accountName ?? "Sem conta";
        const kindLabel = extracted.type === "income" ? "entrada" : "gasto";
        const instLabel =
          "installments" in result && result.installments && result.installments > 1
            ? ` em ${result.installments}x de ${formatCurrency(result.installmentAmount)}`
            : "";
        const details = [
          extracted.description,
          formatDate(extracted.date),
          accLabel,
          methodLabel,
        ]
          .filter(Boolean)
          .join(" · ");

        setMessages((prev) => [
          ...prev,
          {
            id: genId(),
            role: "assistant",
            content: `Pronto! Li o comprovante e lancei ${kindLabel} de ${formatCurrency(extracted.amount)}${instLabel} em ${fallbackCategory} (${details}). Se quiser alterar conta, categoria ou apagar, é só avisar.`,
            createdAt: Date.now(),
          },
        ]);
        if (!isOpen) setUnread((u) => u + 1);
      } catch (err) {
        const msg =
          err instanceof ReceiptParseError || err instanceof OpenRouterError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Não consegui ler este comprovante.";
        setMessages((prev) => [
          ...prev,
          {
            id: genId(),
            role: "assistant",
            content: `Não consegui processar o comprovante: ${msg}`,
            createdAt: Date.now(),
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [apiKey, isOpen, sending],
  );

  const value = useMemo<ChatContextValue>(
    () => ({ messages, sending, isOpen, unread, open, close, send, sendWithReceipt, clear }),
    [messages, sending, isOpen, unread, open, close, send, sendWithReceipt, clear],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used within ChatProvider");
  return ctx;
}
