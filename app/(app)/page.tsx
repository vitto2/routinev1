import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { getHabitsWithSchedules } from "@/lib/data/habits";
import { getPillars } from "@/lib/data/pillars";
import { getLogsForRange } from "@/lib/data/logs";
import { getTasksInRange } from "@/lib/data/tasks";
import { addDaysISO, currentHour, todayISO } from "@/lib/dates";
import { buildHome } from "@/lib/progress/home";
import { FOCUS_LOOKBACK_DAYS } from "@/lib/progress/focus";
import { parsePeriod } from "@/components/progress/PeriodSwitch";
import { EvolutionDashboard } from "@/components/evolution/EvolutionDashboard";

/**
 * Página principal: evolução. Lê os dados e monta o modelo em `buildHome` (lib/progress/home.ts),
 * que é função pura e testável. Registrar continua na aba Hoje (docs/PLANO_V3.md).
 */
export default async function EvolutionPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  const { p } = await searchParams;
  const period = parsePeriod(p);

  const { user } = await requireUser();
  const supabase = await createClient();
  const profile = await getOrCreateProfile(supabase, user.id);
  const today = todayISO(profile.timezone);
  const hour = currentHour(profile.timezone);

  const [habits, logs, pillars, tasks] = await Promise.all([
    getHabitsWithSchedules(supabase),
    getLogsForRange(supabase, addDaysISO(today, -FOCUS_LOOKBACK_DAYS), today),
    getPillars(supabase, { includeArchived: true }),
    getTasksInRange(supabase, addDaysISO(today, -(period - 1)), today),
  ]);

  const view = buildHome({
    habits,
    logs,
    pillars,
    tasks,
    today,
    hour,
    period,
    displayName: profile.display_name,
  });

  return <EvolutionDashboard view={view} />;
}
