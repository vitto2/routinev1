import { addDaysISO, compareISO, weekRangeOf } from "@/lib/dates";
import { formatStreak } from "@/lib/gamification";
import { dailyScore } from "@/lib/scoring";
import type { HabitLog, HabitWithSchedules } from "@/types/domain";
import type { FocusItem } from "@/lib/progress/focus";

/** Evolução: consistência dia a dia e frases de leitura. Funções puras, testadas. */

type LogMap = Map<string, HabitLog>; // key: `${habitId}:${data}`

export interface DayPoint {
  date: string;
  /** 0 a 1; null quando nada estava programado naquele dia */
  percent: number | null;
  scheduled: number;
  completed: number;
}

/**
 * Consistência de cada dia. Usa o score diário (só hábitos de dia fixo), igual ao
 * "100% do dia" da tela Hoje. Cota semanal entra nas semanas, não nos dias.
 */
export function dayPoints(
  habits: HabitWithSchedules[],
  logs: LogMap,
  dates: string[],
): DayPoint[] {
  return dates.map((date) => {
    const dayLogs = new Map<string, HabitLog>();
    for (const habit of habits) {
      const log = logs.get(`${habit.id}:${date}`);
      if (log) dayLogs.set(habit.id, log);
    }
    const score = dailyScore(habits, dayLogs, date);
    return { date, percent: score.percent, scheduled: score.scheduled, completed: score.completed };
  });
}

export interface HeatCell extends DayPoint {
  /** depois de hoje: sem dado, não entra na cor */
  future: boolean;
}

/**
 * Mapa de constância: `weeks` colunas (semanas de segunda a domingo) e 7 linhas por coluna.
 * A última coluna é a semana de hoje; os dias que ainda não chegaram ficam como `future`.
 */
export function heatmapColumns(
  habits: HabitWithSchedules[],
  logs: LogMap,
  today: string,
  weeks = 12,
): HeatCell[][] {
  const firstMonday = addDaysISO(weekRangeOf(today).start, -7 * (weeks - 1));
  const dates = Array.from({ length: weeks * 7 }, (_, i) => addDaysISO(firstMonday, i));
  const points = dayPoints(habits, logs, dates);

  return Array.from({ length: weeks }, (_, col) =>
    points.slice(col * 7, col * 7 + 7).map((point): HeatCell => {
      const future = compareISO(point.date, today) > 0;
      return future
        ? { ...point, future, percent: null, scheduled: 0, completed: 0 }
        : { ...point, future };
    }),
  );
}

/** Nível de cor da grade: 0 (sem dado ou nada feito) a 4 (tudo feito). */
export function heatLevel(percent: number | null): 0 | 1 | 2 | 3 | 4 {
  if (percent === null || percent <= 0) return 0;
  if (percent >= 1) return 4;
  if (percent >= 0.75) return 3;
  if (percent >= 0.5) return 2;
  return 1;
}

export interface InsightInput {
  items: FocusItem[];
  /** variação da constância em pontos percentuais contra o período anterior (null sem base) */
  delta: number | null;
  /** rótulo do período anterior, ex.: "30 dias anteriores" */
  previousLabel: string;
}

/**
 * Até três frases curtas de leitura, em ordem de utilidade: variação do período, hábito mais
 * constante e um recorde que está parado (para retomar).
 */
export function insightLines({ items, delta, previousLabel }: InsightInput): string[] {
  const lines: string[] = [];

  if (delta !== null && Math.abs(delta) >= 1) {
    const abs = Math.round(Math.abs(delta));
    const word = abs === 1 ? "ponto" : "pontos";
    lines.push(
      delta > 0
        ? `Você subiu ${abs} ${word} em relação aos ${previousLabel}.`
        : `Você caiu ${abs} ${word} em relação aos ${previousLabel}.`,
    );
  }

  const steadiest = items
    .filter((item) => item.rate30 !== null && item.rate30 >= 0.8)
    .sort((a, b) => (b.rate30 ?? 0) - (a.rate30 ?? 0))[0];
  if (steadiest) {
    lines.push(
      `${steadiest.habit.name} é o hábito mais constante: ${Math.round((steadiest.rate30 ?? 0) * 100)}% nos últimos 30 dias.`,
    );
  }

  const paused = items.find((item) => item.unit === "days" && item.current === 0 && item.best >= 7);
  if (paused) {
    lines.push(
      `${paused.habit.name} tem recorde de ${formatStreak(paused.best, "days")}. Marque hoje para começar uma nova sequência.`,
    );
  }

  return lines.slice(0, 3);
}
