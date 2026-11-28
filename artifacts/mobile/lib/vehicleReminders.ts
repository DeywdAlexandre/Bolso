import { fromIsoDay, toIsoDay } from "./format";
import type { VehicleReminder, VehicleReminderKind } from "./types";

/** Faltando quantos dias o lembrete por data passa a ser destacado. */
export const SOON_DAYS = 30;
/** Faltando quantos km o lembrete por quilometragem passa a ser destacado. */
export const SOON_KM = 500;

export const REMINDER_KINDS: {
  kind: VehicleReminderKind;
  label: string;
  icon: string;
  yearly: boolean;
  defaultKmInterval?: number;
}[] = [
  { kind: "ipva", label: "IPVA", icon: "file-text", yearly: true },
  { kind: "seguro", label: "Seguro", icon: "shield", yearly: true },
  { kind: "licenciamento", label: "Licenciamento", icon: "clipboard", yearly: true },
  { kind: "revisao", label: "Revisão", icon: "tool", yearly: true, defaultKmInterval: 10000 },
  { kind: "pneus", label: "Pneus / Rodízio", icon: "disc", yearly: false, defaultKmInterval: 10000 },
  { kind: "freios", label: "Freios / Pastilhas", icon: "alert-octagon", yearly: false, defaultKmInterval: 20000 },
  { kind: "filtros", label: "Filtros", icon: "wind", yearly: false, defaultKmInterval: 10000 },
  { kind: "correia", label: "Correia / Corrente", icon: "sliders", yearly: false, defaultKmInterval: 50000 },
  { kind: "bateria", label: "Bateria", icon: "battery-charging", yearly: false },
  { kind: "outro", label: "Outro", icon: "bell", yearly: false },
];

export type ReminderState = "overdue" | "soon" | "ok" | "done";

export type ReminderStatus = {
  state: ReminderState;
  days: number;
  kmRemaining?: number;
};

/** Dias entre dois dias YYYY-MM-DD (positivo = `to` é depois de `from`). */
export function daysUntil(from: string, to: string): number {
  const a = fromIsoDay(from);
  const b = fromIsoDay(to);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

const STATE_RANK: Record<ReminderState, number> = {
  overdue: 0,
  soon: 1,
  ok: 2,
  done: 3,
};

function worseState(a: ReminderState, b: ReminderState): ReminderState {
  return STATE_RANK[a] <= STATE_RANK[b] ? a : b;
}

export function reminderStatus(
  r: VehicleReminder,
  today: string = toIsoDay(new Date()),
  currentOdometer?: number | null,
): ReminderStatus {
  if (r.doneAt) return { state: "done", days: 0 };

  let dateState: ReminderState = "ok";
  let days = 0;
  const hasDate = !!r.dueDate;
  if (r.dueDate) {
    days = daysUntil(today, r.dueDate);
    dateState = days < 0 ? "overdue" : days <= SOON_DAYS ? "soon" : "ok";
  }

  const hasKm = r.dueKm != null && r.dueKm > 0 && currentOdometer != null;
  if (!hasKm) {
    return { state: hasDate ? dateState : "ok", days };
  }

  const kmRemaining = r.dueKm! - currentOdometer!;
  const kmState: ReminderState = kmRemaining <= 0 ? "overdue" : kmRemaining <= SOON_KM ? "soon" : "ok";
  const combined = hasDate ? worseState(dateState, kmState) : kmState;
  return { state: combined, days, kmRemaining };
}

function formatKmShort(km: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(Math.abs(Math.round(km)));
}

/** Texto curto: "vence hoje", "vence em 12 dias", "faltam 350 km", "passou 120 km". */
export function reminderLabel(status: ReminderStatus, r?: Pick<VehicleReminder, "dueDate" | "dueKm">): string {
  const { state, days, kmRemaining } = status;
  if (state === "done") return "Concluído";

  const parts: string[] = [];
  const includeDate = r ? !!r.dueDate : kmRemaining == null || days !== 0;
  if (includeDate) {
    if (days === 0) parts.push("vence hoje");
    else if (days === 1) parts.push("vence amanhã");
    else if (days > 0) parts.push(`vence em ${days} dias`);
    else parts.push(days === -1 ? "venceu ontem" : `venceu há ${Math.abs(days)} dias`);
  }

  if (kmRemaining != null) {
    if (kmRemaining <= 0) parts.push(`passou ${formatKmShort(kmRemaining)} km`);
    else parts.push(`faltam ${formatKmShort(kmRemaining)} km`);
  }

  return parts.join(" · ") || "Em dia";
}

/** Mesmo dia e mês no ano seguinte (29/02 vira 28/02 em ano não bissexto). */
export function nextYear(dueDate: string): string {
  const d = fromIsoDay(dueDate);
  const day = d.getDate();
  d.setDate(1);
  d.setFullYear(d.getFullYear() + 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toIsoDay(d);
}

/** Alterações a gravar quando o usuário conclui o lembrete. */
export function completionPatch(
  r: VehicleReminder,
  now: Date = new Date(),
  currentOdometer?: number | null,
): Partial<VehicleReminder> {
  const repeatsDate = !!(r.repeatsYearly && r.dueDate);
  const repeatsKm = !!(r.repeatEveryKm && r.repeatEveryKm > 0 && r.dueKm != null);

  if (repeatsDate || repeatsKm) {
    const patch: Partial<VehicleReminder> = {};
    if (repeatsDate && r.dueDate) patch.dueDate = nextYear(r.dueDate);
    if (repeatsKm && r.repeatEveryKm) {
      const baseKm = currentOdometer != null ? Math.max(currentOdometer, 0) : (r.dueKm ?? 0);
      patch.dueKm = baseKm + r.repeatEveryKm;
    }
    return patch;
  }

  return { doneAt: now.toISOString() };
}

/** Pendentes primeiro (do mais urgente ao menos urgente), concluídos por último. */
export function sortReminders(
  list: VehicleReminder[],
  today: string = toIsoDay(new Date()),
  currentOdometer?: number | null,
): VehicleReminder[] {
  return [...list].sort((a, b) => {
    if (!!a.doneAt !== !!b.doneAt) return a.doneAt ? 1 : -1;
    const sa = reminderStatus(a, today, currentOdometer);
    const sb = reminderStatus(b, today, currentOdometer);
    if (STATE_RANK[sa.state] !== STATE_RANK[sb.state]) {
      return STATE_RANK[sa.state] - STATE_RANK[sb.state];
    }
    if (a.dueDate && b.dueDate) {
      const cmp = a.dueDate.localeCompare(b.dueDate);
      if (cmp !== 0) return cmp;
    }
    if (sa.kmRemaining != null && sb.kmRemaining != null) {
      return sa.kmRemaining - sb.kmRemaining;
    }
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return (a.dueKm ?? Infinity) - (b.dueKm ?? Infinity);
  });
}

/** O pendente mais urgente, se houver. */
export function mostUrgent(
  list: VehicleReminder[],
  today: string = toIsoDay(new Date()),
  currentOdometer?: number | null,
): VehicleReminder | null {
  return sortReminders(list, today, currentOdometer).find((r) => !r.doneAt) ?? null;
}
