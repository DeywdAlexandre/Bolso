import { Platform } from "react-native";

export type QuickActionId = "new-tx" | "finn" | "shifts" | "vehicles";

type QuickActionItem = {
  id: QuickActionId;
  title: string;
  subtitle?: string;
  icon?: string;
  params?: Record<string, string>;
};

const isAndroid = Platform.OS === "android";

/**
 * No Android, o módulo nativo procura o ícone em R.drawable/R.mipmap do próprio APK.
 * Usar `ic_launcher_round` garante ícone válido no APK instalado sem exibir ícone quebrado.
 */
const SHORTCUTS: QuickActionItem[] = [
  {
    id: "new-tx",
    title: "Novo Gasto",
    subtitle: "Registrar lançamento",
    icon: isAndroid ? "ic_launcher_round" : "add",
  },
  {
    id: "finn",
    title: "Falar com Finn",
    subtitle: "Assistente IA",
    icon: isAndroid ? "ic_launcher_round" : "message",
  },
  {
    id: "shifts",
    title: "Escalas",
    subtitle: "Agenda de plantões",
    icon: isAndroid ? "ic_launcher_round" : "date",
  },
  {
    id: "vehicles",
    title: "Veículos",
    subtitle: "Abastecer e manter",
    icon: isAndroid ? "ic_launcher_round" : "location",
  },
];

type Handler = (id: QuickActionId) => void;

/** Registra os atalhos de toque longo no ícone do app (Android/iOS). */
export function registerQuickActions(): void {
  if (Platform.OS === "web") return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const QuickActions = require("expo-quick-actions") as typeof import("expo-quick-actions");
    if (!QuickActions?.setItems) return;
    void QuickActions.setItems(SHORTCUTS).catch(() => {});
  } catch {
    // ignore
  }
}

/** Retorna o atalho que abriu o app fechado (cold start), se houver. */
export function getInitialQuickAction(): QuickActionId | null {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const QuickActions = require("expo-quick-actions") as typeof import("expo-quick-actions");
    return (QuickActions?.initial?.id as QuickActionId | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Escuta cliques nos atalhos enquanto o app já está aberto ou em segundo plano. */
export function listenQuickActions(onAction: Handler): () => void {
  if (Platform.OS === "web") return () => {};
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const QuickActions = require("expo-quick-actions") as typeof import("expo-quick-actions");
    if (!QuickActions?.addListener) return () => {};
    const sub = QuickActions.addListener((action) => {
      const id = action?.id as QuickActionId | undefined;
      if (id) onAction(id);
    });
    return () => {
      try {
        sub?.remove();
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}
