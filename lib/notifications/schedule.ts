import { formatInTimeZone } from "date-fns-tz";

/**
 * Horários (hora local do usuário) em que o app avisa das tarefas pendentes do dia.
 * O aviso só sai quando há algo pendente. Para mudar a frequência, edite esta lista (em ordem).
 */
export const NUDGE_HOURS = [9, 12, 15, 18, 21] as const;

/** Janela da noite (hora local): usada pelo aviso de revisão semanal, no domingo. */
export const EVENING_HOURS = { from: 18, to: 22 } as const;

/** Quantos minutos antes do horário da tarefa avisar, e por quanto tempo ainda vale avisar depois. */
export const TASK_LEAD_MINUTES = 15;
export const TASK_GRACE_MINUTES = 60;

export interface LocalMoment {
  date: string; // YYYY-MM-DD no fuso do usuário
  hour: number;
  minutes: number; // minutos desde 00:00 local
}

export function localMoment(now: Date, timezone: string): LocalMoment {
  const date = formatInTimeZone(now, timezone, "yyyy-MM-dd");
  const hour = Number(formatInTimeZone(now, timezone, "H"));
  const minute = Number(formatInTimeZone(now, timezone, "m"));
  return { date, hour, minutes: hour * 60 + minute };
}

export function inWindow(hour: number, window: { from: number; to: number }) {
  return hour >= window.from && hour < window.to;
}

/** "HH:MM" ou "HH:MM:SS" -> minutos desde 00:00. */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** A tarefa com horário já está na janela de aviso? (15 min antes até 60 min depois) */
export function isTaskReminderDue(
  task: { due_date: string; due_time: string },
  moment: LocalMoment,
): boolean {
  if (task.due_date !== moment.date) return false;
  const due = timeToMinutes(task.due_time);
  return (
    moment.minutes >= due - TASK_LEAD_MINUTES &&
    moment.minutes < due + TASK_GRACE_MINUTES
  );
}

export function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** Por quanto tempo depois do horário do hábito o lembrete ainda vale (cron atrasado, app fora do ar). */
export const HABIT_REMINDER_GRACE_MINUTES = 60;

/** O horário de lembrete do hábito chegou (e ainda não passou da tolerância)? */
export function isHabitReminderDue(reminderTime: string, moment: LocalMoment): boolean {
  const at = timeToMinutes(reminderTime);
  return moment.minutes >= at && moment.minutes < at + HABIT_REMINDER_GRACE_MINUTES;
}

/**
 * Horário de aviso mais recente que já deveria ter saído nesta hora (ex.: 13h -> 12).
 * Antes do primeiro horário, null. `slots` precisa estar em ordem crescente.
 */
export function dueNudgeSlot(hour: number, slots: readonly number[] = NUDGE_HOURS): number | null {
  let due: number | null = null;
  for (const slot of slots) {
    if (hour >= slot) due = slot;
  }
  return due;
}

/** Identifica o aviso dentro do dia (guardado no perfil para não repetir). Ex.: "2026-11-29@12". */
export function nudgeKey(date: string, slot: number): string {
  return `${date}@${String(slot).padStart(2, "0")}`;
}

const TITLE_MAX_CHARS = 40;

/** Nomes para o corpo do aviso: "Pagar conta, Ligar para o dentista e mais 2". */
export function summarizeTitles(titles: string[], max = 3): string {
  const names = titles.map((title) => {
    const clean = title.replace(/\s+/g, " ").trim() || "Sem título";
    // Array.from corta por caractere (emoji conta como um), sem partir um símbolo ao meio.
    const chars = Array.from(clean);
    return chars.length > TITLE_MAX_CHARS
      ? `${chars.slice(0, TITLE_MAX_CHARS - 1).join("").trimEnd()}…`
      : clean;
  });
  const shown = names.slice(0, max).join(", ");
  const rest = names.length - max;
  return rest > 0 ? `${shown} e mais ${rest}` : shown;
}
