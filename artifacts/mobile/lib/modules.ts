import type { ModuleTabName, TabName } from "./types";

export type ModuleMeta = {
  id: ModuleTabName;
  title: string;
  shortTitle: string;
  description: string;
  route: `/${ModuleTabName}`;
  icon: "wallet-outline" | "car-sport-outline" | "calendar-outline" | "flag-outline" | "briefcase-outline";
  iconActive: "wallet" | "car-sport" | "calendar" | "flag" | "briefcase";
  accent: string;
};

/** Todos os módulos principais do Prisma, sempre acessíveis sem precisar esconder nenhum. */
export const APP_MODULES: ModuleMeta[] = [
  {
    id: "finance",
    title: "Finanças",
    shortTitle: "Finanças",
    description: "Saldo, cartões e extrato",
    route: "/finance",
    icon: "wallet-outline",
    iconActive: "wallet",
    accent: "#22C55E",
  },
  {
    id: "vehicles",
    title: "Veículos",
    shortTitle: "Veículos",
    description: "Consumo, Flex e manutenção",
    route: "/vehicles",
    icon: "car-sport-outline",
    iconActive: "car-sport",
    accent: "#3B82F6",
  },
  {
    id: "shifts",
    title: "Escalas",
    shortTitle: "Escalas",
    description: "Plantões, extras e trocas",
    route: "/shifts",
    icon: "calendar-outline",
    iconActive: "calendar",
    accent: "#8B5CF6",
  },
  {
    id: "goals",
    title: "Metas",
    shortTitle: "Metas",
    description: "Sonhos e rendimentos",
    route: "/goals",
    icon: "flag-outline",
    iconActive: "flag",
    accent: "#F59E0B",
  },
  {
    id: "loans",
    title: "Empréstimos",
    shortTitle: "Emprést.",
    description: "Pessoas, parcelas e agenda",
    route: "/loans",
    icon: "briefcase-outline",
    iconActive: "briefcase",
    accent: "#EC4899",
  },
];

export type QuickShortcut = {
  key: string;
  label: string;
  route: string;
  icon: "list" | "credit-card" | "pie-chart" | "trending-up" | "repeat" | "settings";
};

export const MORE_SHORTCUTS: QuickShortcut[] = [
  { key: "history", label: "Extrato", route: "/history", icon: "list" },
  { key: "accounts", label: "Contas", route: "/accounts", icon: "credit-card" },
  { key: "budgets", label: "Orçamentos", route: "/budgets", icon: "pie-chart" },
  { key: "forecast", label: "Previsão", route: "/forecast", icon: "trending-up" },
  { key: "recurring", label: "Fixos", route: "/recurring", icon: "repeat" },
  { key: "settings", label: "Ajustes", route: "/settings", icon: "settings" },
];

export const DEFAULT_PINNED_TABS: [ModuleTabName, ModuleTabName] = ["finance", "vehicles"];

const VALID_MODULES = new Set<ModuleTabName>(APP_MODULES.map((m) => m.id));

/**
 * Resolve exatamente os 2 módulos fixados na barra inferior (ao lado de Início e Mais).
 * Compatível com preferências antigas de 3 abas: preserva as 2 primeiras escolhidas.
 */
export function resolvePinnedTabs(activeTabs?: TabName[]): [ModuleTabName, ModuleTabName] {
  const unique: ModuleTabName[] = [];
  for (const t of activeTabs ?? []) {
    if (t !== "index" && VALID_MODULES.has(t as ModuleTabName) && !unique.includes(t as ModuleTabName)) {
      unique.push(t as ModuleTabName);
    }
    if (unique.length === 2) break;
  }
  for (const fallback of DEFAULT_PINNED_TABS) {
    if (unique.length === 2) break;
    if (!unique.includes(fallback)) unique.push(fallback);
  }
  return [unique[0]!, unique[1]!];
}

/** Por padrão todos os widgets são visíveis na Home; só oculta se o usuário marcou explicitamente. */
export function isWidgetVisible(id: ModuleTabName, hiddenWidgets?: ModuleTabName[]): boolean {
  return !(hiddenWidgets ?? []).includes(id);
}
