import { Platform } from "react-native";

export type QuickActionId = "new-tx" | "finn" | "shifts" | "vehicles";

type QuickActionItem = {
  id: QuickActionId;
  title: string;
  subtitle?: string;
  icon?: string;
  params?: Record<string, string>;
};

const SHORTCUTS: QuickActionItem[] = [
  { id: "new-tx", title: "Novo Gasto", subtitle: "Registrar lançamento", icon: "add" },
  { id: "finn", title: "Falar com Finn", subtitle: "Assistente IA", icon: "message" },
  { id: "shifts", title: "Escalas", subtitle: "Agenda de plantões", icon: "date" },
  { id: "vehicles", title: "Veículos", subtitle: "Abastecer e manter", icon: "location" },
];

type Handler = (id: QuickActionId) => void;

/**
 * Registra os atalhos de toque longo no ícone do app (Android/iOS) e escuta cliques.
 * Retorna função de limpeza; faz no-op seguro no Web ou se o módulo nativo não estiver no APK.
 */
export function setupQuickActions(onAction: Handler): () => void {
  if (Platform.OS === "web") return () => {};

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const QuickActions = require("expo-quick-actions") as typeof import("expo-quick-actions");
    if (!QuickActions?.setItems) return () => {};

    void QuickActions.setItems(SHORTCUTS).catch(() => {});

    // Atalho que abriu o app fechado (cold start)
    const initialId = QuickActions.initial?.id as QuickActionId | undefined;
    if (initialId) {
      setTimeout(() => onAction(initialId), 350);
    }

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
