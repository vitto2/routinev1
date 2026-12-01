import { addDaysISO, formatDisplayDate } from "@/lib/dates";
import { formatLongDate, greetingFor } from "@/lib/dates/long";
import { DEFAULT_ACCENT } from "@/lib/constants/appearance";
import { challengeOf, type ChallengeInfo } from "@/lib/challenges";
import { scoreForDays, type Score } from "@/lib/scoring";
import { activeDays, periodDays, taskStats } from "@/lib/progress/period";
import { FOCUS_LOOKBACK_DAYS, focusItems, heroFocus, type FocusItem } from "@/lib/progress/focus";
import { dayPoints, heatmapColumns, insightLines, type HeatCell } from "@/lib/progress/evolution";
import { routineStreak, type RoutineStreak } from "@/lib/progress/routine";
import { seriesTrend, weeklySeries, type SeriesPoint, type Trend } from "@/lib/progress/series";
import type { PeriodDays } from "@/components/progress/PeriodSwitch";
import type { HabitLog, HabitWithSchedules, Pillar, Task } from "@/types/domain";

/** Semanas no mapa de constância e no gráfico (12 semanas = 84 dias). */
export const HOME_WEEKS = 12;

export interface HomeInput {
  habits: HabitWithSchedules[];
  /** logs da janela de FOCUS_LOOKBACK_DAYS, indexados por `${habitId}:${data}` */
  logs: Map<string, HabitLog>;
  pillars: Pillar[];
  tasks: Task[];
  today: string;
  hour: number;
  period: PeriodDays;
  displayName: string | null | undefined;
}

export interface HomeFocusRow {
  item: FocusItem;
  /** cor do hábito, ou do pilar quando o hábito não tem a sua */
  color: string | null;
  icon: string | null;
  /** valor registrado hoje (hábitos de quantidade e tempo) */
  todayValue: number;
}

export interface HomeLightSource {
  color: string;
  strength: number;
}

export interface HomeView {
  greeting: string;
  longDate: string;
  period: PeriodDays;
  /** primeiro dia do período (para o intervalo exibido) */
  periodFirstDay: string;
  today: string;
  hasHabits: boolean;
  routine: RoutineStreak;
  hero: HomeFocusRow | null;
  bestRecord: { name: string; best: number; unit: "days" | "weeks" } | null;
  rows: HomeFocusRow[];
  lightSources: HomeLightSource[];
  score: Score;
  previous: Score;
  perfectDays: number;
  /** variação em pontos percentuais contra o período anterior (null sem base) */
  delta: number | null;
  activeDays: number;
  perWeek: number;
  tasksDone: number;
  weekly: SeriesPoint[];
  weeklyTrend: Trend;
  heat: HeatCell[][];
  insights: string[];
  challenges: { habitId: string; name: string; info: ChallengeInfo }[];
}

const pct = (value: number) => Math.round(value * 100);

/**
 * Monta o modelo da home de evolução a partir dos dados já lidos. Função pura: a página real e a
 * verificação visual com dados fictícios usam exatamente esta função.
 */
export function buildHome(input: HomeInput): HomeView {
  const { habits, logs, pillars, tasks, today, hour, period, displayName } = input;

  const pillarById = new Map(pillars.map((pillar) => [pillar.id, pillar]));
  const colorOf = (habit: HabitWithSchedules) =>
    habit.color ?? (habit.pillar_id ? pillarById.get(habit.pillar_id)?.color : undefined) ?? null;
  const iconOf = (habit: HabitWithSchedules) =>
    habit.icon ?? (habit.pillar_id ? pillarById.get(habit.pillar_id)?.icon : undefined) ?? null;

  const days = periodDays(today, period);
  const previousDays = periodDays(addDaysISO(today, -period), period);

  // Constância do período e do período anterior (cota semanal entra no cálculo).
  const score = scoreForDays(habits, logs, days, today);
  const previous = scoreForDays(habits, logs, previousDays, today);
  const delta =
    score.percent !== null && previous.percent !== null
      ? pct(score.percent) - pct(previous.percent)
      : null;
  const perfectDays = dayPoints(habits, logs, days).filter(
    (day) => day.scheduled > 0 && day.percent === 1,
  ).length;

  // "Há quantos dias você está focado": uma entrada por hábito ativo, com o check de hoje.
  const items = focusItems(habits, logs, today);
  const rows: HomeFocusRow[] = items.map((item) => ({
    item,
    color: colorOf(item.habit),
    icon: iconOf(item.habit),
    todayValue: Number(logs.get(`${item.habit.id}:${today}`)?.value ?? 0),
  }));
  const heroItem = heroFocus(items);
  const hero = heroItem ? (rows.find((row) => row.item === heroItem) ?? null) : null;

  const bestRecord = items.reduce<HomeView["bestRecord"]>(
    (top, item) =>
      item.best > (top?.best ?? 0) ? { name: item.habit.name, best: item.best, unit: item.unit } : top,
    null,
  );

  // Luz da rotina: cada hábito em sequência de dias acende uma mancha com a sua cor.
  const lightSources: HomeLightSource[] = rows
    .filter((row) => row.item.unit === "days" && row.item.current > 0)
    .slice(0, 4)
    .map((row) => ({
      color: row.color ?? DEFAULT_ACCENT,
      strength: Math.max(0.2, row.item.current / 30),
    }));

  const weekly = weeklySeries(habits, logs, today, HOME_WEEKS);
  const insights = insightLines({
    items,
    delta,
    previousLabel: `${period} dias anteriores`,
  });

  const challenges = habits.flatMap((habit) => {
    if (!habit.active) return [];
    const info = challengeOf(habit, logs, today);
    return info && info.status !== "finished" ? [{ habitId: habit.id, name: habit.name, info }] : [];
  });

  const taskSummary = taskStats(tasks, today);

  return {
    greeting: `${greetingFor(hour)}${displayName ? `, ${displayName.split(" ")[0]}` : ""}.`,
    longDate: formatLongDate(today),
    period,
    periodFirstDay: days[0],
    today,
    hasHabits: habits.some((habit) => habit.active),
    routine: routineStreak(habits, logs, today, FOCUS_LOOKBACK_DAYS),
    hero,
    bestRecord,
    rows,
    lightSources,
    score,
    previous,
    perfectDays,
    delta,
    activeDays: activeDays(habits, logs, days, today),
    perWeek: Math.round((score.completed / (period / 7)) * 10) / 10,
    tasksDone: taskSummary.completed,
    weekly,
    weeklyTrend: seriesTrend(weekly),
    heat: heatmapColumns(habits, logs, today, HOME_WEEKS),
    insights,
    challenges,
  };
}

/** Texto do intervalo do resumo: "1/11/2026 a 1/12/2026". */
export function periodRangeLabel(view: HomeView): string {
  return `${formatDisplayDate(view.periodFirstDay)} a ${formatDisplayDate(view.today)}`;
}
