import { Platform } from "react-native";
import { addDaysIso, formatCurrency, fromIsoDay } from "../format";
import { formatHours, normalizeTime, shiftHours } from "../shifts";
import type { Shift } from "../types";

export type CalendarExportResult = {
  created: number;
  skipped: number;
  calendarTitle: string;
};

/**
 * Sincroniza os plantões de um mês diretamente para a agenda nativa do celular (Google/Apple Calendar),
 * pulando eventos que já existam no mesmo horário e título.
 */
export async function exportShiftsToDeviceCalendar(
  shifts: Shift[],
  year: number,
  monthIndex: number,
): Promise<CalendarExportResult> {
  if (Platform.OS === "web") {
    throw new Error("Sincronização direta com a agenda só está disponível no aplicativo mobile.");
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Calendar = require("expo-calendar") as typeof import("expo-calendar");
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Permissão de acesso à agenda negada.");
  }

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter((c) => c.allowsModifications);
  const target =
    writable.find((c) => c.isPrimary) ??
    writable.find((c) => c.accessLevel === Calendar.CalendarAccessLevel.OWNER) ??
    writable[0];

  if (!target) {
    throw new Error("Nenhuma agenda gravável encontrada neste aparelho.");
  }

  const prefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  const monthShifts = shifts.filter((s) => s.date.startsWith(prefix));
  if (monthShifts.length === 0) {
    return { created: 0, skipped: 0, calendarTitle: target.title };
  }

  const rangeStart = new Date(year, monthIndex, 1, 0, 0, 0);
  const rangeEnd = new Date(year, monthIndex + 1, 2, 23, 59, 59);
  const existing = await Calendar.getEventsAsync([target.id], rangeStart, rangeEnd);

  const existingKeys = new Set(
    existing.map((ev) => {
      const d = new Date(ev.startDate);
      return `${ev.title?.trim().toLowerCase()}|${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}:${d.getMinutes()}`;
    }),
  );

  let created = 0;
  let skipped = 0;

  for (const s of monthShifts) {
    const startStr = normalizeTime(s.startTime) ?? "07:00";
    const endStr = normalizeTime(s.endTime) ?? "19:00";
    const [sh, sm] = startStr.split(":").map(Number);
    const [eh, em] = endStr.split(":").map(Number);

    const startDay = fromIsoDay(s.date);
    const startDate = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate(), sh ?? 7, sm ?? 0, 0);

    const overnight = (eh ?? 19) * 60 + (em ?? 0) <= (sh ?? 7) * 60 + (sm ?? 0);
    const endDay = overnight ? fromIsoDay(addDaysIso(s.date, 1)) : startDay;
    const endDate = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate(), eh ?? 19, em ?? 0, 0);

    const title = s.type === "extra" ? `${s.name} (Extra)` : s.name;
    const key = `${title.trim().toLowerCase()}|${startDate.getFullYear()}-${startDate.getMonth()}-${startDate.getDate()}-${startDate.getHours()}:${startDate.getMinutes()}`;

    if (existingKeys.has(key)) {
      skipped++;
      continue;
    }

    const notesParts = [`Duração: ${formatHours(shiftHours(startStr, endStr))}`];
    if (s.type === "extra" && s.value) notesParts.push(`Valor: ${formatCurrency(s.value)}`);
    if (s.notes?.trim()) notesParts.push(s.notes.trim());

    await Calendar.createEventAsync(target.id, {
      title,
      startDate,
      endDate,
      location: s.location?.trim() || undefined,
      notes: notesParts.join(" · "),
    });
    existingKeys.add(key);
    created++;
  }

  return { created, skipped, calendarTitle: target.title };
}
