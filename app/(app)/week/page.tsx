import Link from "next/link";
import { CalendarDays, CalendarRange, ClipboardList } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { getHabitsWithSchedules } from "@/lib/data/habits";
import { getLogsForRange } from "@/lib/data/logs";
import { todayISO, weekRangeOf, addDaysISO } from "@/lib/dates";
import { formatDayMonthShort } from "@/lib/dates/long";
import { isScheduledOn } from "@/lib/scheduling";
import { weeklyScore } from "@/lib/scoring";
import { WeekGrid } from "@/components/progress/WeekGrid";
import { EmptyState } from "@/components/layout/EmptyState";
import { PageHeader } from "@/components/layout/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

export default async function WeekPage() {
  const { user } = await requireUser();
  const supabase = await createClient();
  const profile = await getOrCreateProfile(supabase, user.id);
  const today = todayISO(profile.timezone);

  const { start, end, days } = weekRangeOf(today);
  const previousWeekStart = addDaysISO(start, -7);
  const previousWeekEnd = addDaysISO(end, -7);

  const [habits, logs, previousLogs] = await Promise.all([
    getHabitsWithSchedules(supabase),
    getLogsForRange(supabase, start, end),
    getLogsForRange(supabase, previousWeekStart, previousWeekEnd),
  ]);

  const currentScore = weeklyScore(habits, logs, days, today);
  const previousDays = Array.from({ length: 7 }, (_, i) => addDaysISO(previousWeekStart, i));
  const previousScore = weeklyScore(habits, previousLogs, previousDays, today);
  const visibleHabits = habits.filter((h) =>
    days.some((d) => isScheduledOn(h.habit_schedules, d)),
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Sua semana" />

      <Surface data-ui="score-card" className="space-y-3">
        <p className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
          {formatDayMonthShort(start)} a {formatDayMonthShort(end)}
        </p>
        <div className="flex items-end justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">Consistência da semana</p>
          <p className="text-3xl leading-none font-bold">
            {currentScore.percent !== null ? `${Math.round(currentScore.percent * 100)}%` : "—"}
          </p>
        </div>
        {previousScore.percent !== null ? (
          <p className="text-xs text-muted-foreground">
            Semana anterior: {Math.round(previousScore.percent * 100)}%
          </p>
        ) : null}
      </Surface>

      <div className="grid grid-cols-2 gap-2">
        <Link href="/review" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <ClipboardList className="text-primary" aria-hidden />
          Revisão
        </Link>
        <Link href="/progress/calendar" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <CalendarDays className="text-primary" aria-hidden />
          Calendário
        </Link>
      </div>

      {visibleHabits.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="Nenhum hábito cadastrado ainda."
          actionLabel="Criar hábito"
          actionHref="/habits/new"
        />
      ) : (
        <WeekGrid
          habits={visibleHabits}
          days={days}
          logsByHabitAndDate={logs}
          todayISODate={today}
        />
      )}
    </div>
  );
}
