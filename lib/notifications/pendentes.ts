import type { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_TIMEZONE } from "@/lib/dates";
import { isScheduledOn } from "@/lib/scheduling";
import { localMoment, plural, summarizeTitles } from "@/lib/notifications/schedule";
import type { HabitSchedule } from "@/types/domain";

export type Db = ReturnType<typeof createAdminClient>;

/** Até as 12h, o texto também conta os hábitos ainda não feitos (é o resumo da manhã). */
const MORNING_BEFORE_HOUR = 12;

export interface PendingInput {
  overdue: string[]; // atrasadas, da mais antiga para a mais nova
  today: string[]; // de hoje, por horário
  habitsLeft: number; // hábitos de hoje ainda não feitos
}

/** Texto do aviso. Vazio quando não há nada pendente. */
export function buildPendingText({ overdue, today, habitsLeft }: PendingInput): string {
  const lines = [
    habitsLeft > 0 ? `${plural(habitsLeft, "hábito pendente", "hábitos pendentes")}.` : null,
    overdue.length > 0 ? `Atrasadas: ${summarizeTitles(overdue)}.` : null,
    today.length > 0 ? `Hoje: ${summarizeTitles(today)}.` : null,
  ];
  return lines.filter((line): line is string => line !== null).join(" ");
}

/** Pendências do usuário agora, com o dia decidido pelo fuso do perfil. */
export async function pendingNotificationText(db: Db, userId: string, now: Date): Promise<string> {
  const { data: profile } = await db
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  const moment = localMoment(now, profile?.timezone ?? DEFAULT_TIMEZONE);

  const { data: rows } = await db
    .from("tasks")
    .select("title, due_date")
    .eq("user_id", userId)
    .eq("completed", false)
    .lte("due_date", moment.date)
    .order("due_date", { ascending: true })
    .order("due_time", { ascending: true, nullsFirst: false });
  const pending = rows ?? [];

  return buildPendingText({
    overdue: pending.filter((t) => t.due_date < moment.date).map((t) => t.title),
    today: pending.filter((t) => t.due_date === moment.date).map((t) => t.title),
    habitsLeft:
      moment.hour < MORNING_BEFORE_HOUR ? await countPendingHabits(db, userId, moment.date) : 0,
  });
}

async function countPendingHabits(db: Db, userId: string, date: string): Promise<number> {
  const { data: habits } = await db
    .from("habits")
    .select("id, habit_schedules(*)")
    .eq("user_id", userId)
    .eq("active", true);
  const { data: doneLogs } = await db
    .from("habit_logs")
    .select("habit_id")
    .eq("user_id", userId)
    .eq("log_date", date)
    .eq("completed", true);
  const done = new Set((doneLogs ?? []).map((log) => log.habit_id));

  return ((habits ?? []) as unknown as { id: string; habit_schedules: HabitSchedule[] }[]).filter(
    (h) => isScheduledOn(h.habit_schedules, date) && !done.has(h.id),
  ).length;
}
