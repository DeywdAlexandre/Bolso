import { addDaysIso, formatCurrency, fromIsoDay } from "./format";
import { formatHours, monthStats, normalizeTime, shiftHours } from "./shifts";
import type { Shift } from "./types";

const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Gera resumo textual da escala do mês pronto para enviar no WhatsApp / mensagem. */
export function formatMonthScheduleText(shifts: Shift[], year: number, monthIndex: number): string {
  const prefix = `${year}-${pad(monthIndex + 1)}`;
  const list = shifts
    .filter((s) => s.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const title = `Escala de ${MONTHS[monthIndex]} / ${year}`;
  if (list.length === 0) return `${title}\nNenhum plantão agendado.`;

  const stats = monthStats(list, prefix);
  const lines = [
    `*${title}*`,
    `${list.length} ${list.length === 1 ? "plantão" : "plantões"} · ${formatHours(stats.hours)}${stats.extraTotal > 0 ? ` · Extras: ${formatCurrency(stats.extraTotal)}` : ""}`,
    "",
  ];

  for (const s of list) {
    const d = fromIsoDay(s.date);
    const wd = WEEKDAYS[d.getDay()];
    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const loc = s.location?.trim() ? ` (${s.location.trim()})` : "";
    const tag = s.type === "extra" ? " [Extra]" : "";
    lines.push(`• ${wd} ${day}/${month} · ${s.startTime}–${s.endTime} · ${s.name}${loc}${tag}`);
  }

  return lines.join("\n");
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function toIcsLocal(date: string, hhmm: string): string {
  const [y, m, d] = date.split("-");
  const [h, min] = hhmm.split(":");
  return `${y}${m}${d}T${h}${min}00`;
}

/** Gera arquivo .ics (RFC 5545) com todos os plantões do mês para importar no Google/Apple Calendar. */
export function buildMonthScheduleIcs(shifts: Shift[], year: number, monthIndex: number): string {
  const prefix = `${year}-${pad(monthIndex + 1)}`;
  const list = shifts
    .filter((s) => s.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const nowStamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Prisma//Escalas//PT-BR",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:Escala ${MONTHS[monthIndex]} ${year}`,
  ];

  for (const s of list) {
    const start = normalizeTime(s.startTime) ?? "07:00";
    const end = normalizeTime(s.endTime) ?? "19:00";
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    const overnight = eh! * 60 + em! <= sh! * 60 + sm!;
    const endDate = overnight ? addDaysIso(s.date, 1) : s.date;

    const summary = s.type === "extra" ? `${s.name} (Extra)` : s.name;
    const descParts = [`Duração: ${formatHours(shiftHours(start, end))}`];
    if (s.type === "extra" && s.value) descParts.push(`Valor: ${formatCurrency(s.value)}`);
    if (s.notes?.trim()) descParts.push(s.notes.trim());

    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@prisma.app`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${toIcsLocal(s.date, start)}`,
      `DTEND:${toIcsLocal(endDate, end)}`,
      `SUMMARY:${escapeIcs(summary)}`,
      ...(s.location?.trim() ? [`LOCATION:${escapeIcs(s.location.trim())}`] : []),
      `DESCRIPTION:${escapeIcs(descParts.join(" | "))}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
