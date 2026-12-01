import { addDaysISO, weekRangeOf } from "@/lib/dates";
import { MILESTONES, type StreakUnit } from "@/lib/gamification";
import { activeScheduleOn, isQuotaOn, isScheduledOn } from "@/lib/scheduling";
import { completionsIn, computeStreak, scoreForDays } from "@/lib/scoring";
import type { HabitLog, HabitWithSchedules } from "@/types/domain";

/**
 * "Há quantos dias você está focado": para cada hábito, a sequência atual, desde quando ela
 * começou, o recorde e a faixa dos últimos dias. Funções puras, testadas em tests/focus.test.ts.
 */

/** Janela de leitura: a mesma da tela de Progresso, para sequências longas. */
export const FOCUS_LOOKBACK_DAYS = 400;

/** Dias mostrados na faixa de cada hábito. */
export const FOCUS_STRIP_DAYS = 14;

/** Marcos em semanas, para hábitos de cota ("X vezes por semana"). */
export const WEEK_MILESTONES = [4, 8, 12, 26, 52] as const;

/** Estado de um dia na faixa. A forma (cheio, anel, tracejado, traço) carrega o estado, não só a cor. */
export type FocusDayState = "done" | "partial" | "missed" | "pending" | "off";

export interface FocusDay {
  date: string;
  state: FocusDayState;
}

export interface FocusItem {
  habit: HabitWithSchedules;
  unit: StreakUnit;
  /** dias (ou semanas) seguidos até hoje; "hoje" pendente não quebra a sequência */
  current: number;
  best: number;
  /** primeiro dia (ou início da primeira semana) da sequência atual */
  since: string | null;
  /** a janela de cálculo acabou antes da sequência: o valor real pode ser maior */
  capped: boolean;
  /** cota semanal ("X vezes por semana") em vez de dias fixos */
  quota: boolean;
  /** progresso desta semana, só para cota */
  weekly: { done: number; target: number } | null;
  /** faixa dos últimos dias, da mais antiga para hoje (vazia para cota) */
  strip: FocusDay[];
  /** hoje aparece para registrar (programado) */
  todayScheduled: boolean;
  todayDone: boolean;
  /** constância dos últimos 30 dias (considera a cota); null quando nada estava programado */
  rate30: number | null;
  /** próximo marco (dias ou semanas); null quando já passou do último */
  nextMilestone: number | null;
}

type LogMap = Map<string, HabitLog>; // key: `${habitId}:${data}`

/** Próximo marco de uma sequência de `current` dias (ou semanas). */
export function nextMilestone(current: number, unit: StreakUnit): number | null {
  const marks: readonly number[] = unit === "weeks" ? WEEK_MILESTONES : MILESTONES;
  return marks.find((m) => m > current) ?? null;
}

/** Estado de um dia na faixa. Dias antes do início do hábito ficam "off". */
export function focusDayState(
  habit: HabitWithSchedules,
  log: HabitLog | undefined,
  date: string,
  today: string,
): FocusDayState {
  if (!isScheduledOn(habit.habit_schedules, date)) return "off";
  if (log?.completed) return "done";
  const measured = habit.tracking_type !== "checkbox";
  if (measured && Number(log?.value ?? 0) > 0) return "partial";
  return date === today ? "pending" : "missed";
}

/** Agrupa o mapa `${habitId}:${data}` por hábito, sem reler o banco. */
function logsByHabit(logs: LogMap): Map<string, Map<string, HabitLog>> {
  const result = new Map<string, Map<string, HabitLog>>();
  for (const [key, log] of logs) {
    const sep = key.indexOf(":");
    const habitId = key.slice(0, sep);
    const date = key.slice(sep + 1);
    let byDate = result.get(habitId);
    if (!byDate) {
      byDate = new Map();
      result.set(habitId, byDate);
    }
    byDate.set(date, log);
  }
  return result;
}

/**
 * Situação de foco de cada hábito ativo. Ordem: hábitos de dias (sequência em dias) primeiro,
 * depois os de cota; dentro de cada grupo, a maior sequência atual primeiro.
 */
export function focusItems(
  habits: HabitWithSchedules[],
  logs: LogMap,
  today: string,
  lookbackDays = FOCUS_LOOKBACK_DAYS,
): FocusItem[] {
  const byHabit = logsByHabit(logs);
  const thisWeek = weekRangeOf(today).days;
  const last30 = Array.from({ length: 30 }, (_, i) => addDaysISO(today, -(29 - i)));
  const stripDates = Array.from({ length: FOCUS_STRIP_DAYS }, (_, i) =>
    addDaysISO(today, -(FOCUS_STRIP_DAYS - 1 - i)),
  );

  const items = habits
    .filter((habit) => habit.active)
    .map((habit): FocusItem => {
      const byDate = byHabit.get(habit.id) ?? new Map<string, HabitLog>();
      const streak = computeStreak(habit, byDate, today, lookbackDays);
      const quota = isQuotaOn(habit.habit_schedules, today);
      const target = activeScheduleOn(habit.habit_schedules, today)?.frequency_target ?? 0;
      const limit = streak.unit === "weeks" ? Math.floor(lookbackDays / 7) : lookbackDays;

      return {
        habit,
        unit: streak.unit,
        current: streak.current,
        best: streak.best,
        since: streak.since,
        capped: streak.current >= limit,
        quota,
        weekly: quota ? { done: completionsIn(habit.id, logs, thisWeek), target } : null,
        strip: quota
          ? []
          : stripDates.map((date) => ({
              date,
              state: focusDayState(habit, byDate.get(date), date, today),
            })),
        todayScheduled: isScheduledOn(habit.habit_schedules, today),
        todayDone: byDate.get(today)?.completed ?? false,
        rate30: scoreForDays([habit], logs, last30, today).percent,
        nextMilestone: nextMilestone(streak.current, streak.unit),
      };
    });

  return items.sort(
    (a, b) =>
      (a.unit === b.unit ? 0 : a.unit === "days" ? -1 : 1) ||
      b.current - a.current ||
      b.best - a.best ||
      a.habit.name.localeCompare(b.habit.name, "pt-BR"),
  );
}

/** Foco em destaque no topo da home: a maior sequência em andamento (ou null se nenhuma). */
export function heroFocus(items: FocusItem[]): FocusItem | null {
  return items.find((item) => item.current > 0) ?? null;
}
