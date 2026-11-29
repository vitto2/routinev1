import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush, type PushPayload, type StoredSubscription } from "@/lib/push";
import { activeScheduleOn, isQuotaOn, isScheduledOn } from "@/lib/scheduling";
import { addDaysISO, weekRangeOf, weekdayOf } from "@/lib/dates";
import { buildNudge, nudgeSlotDue } from "@/lib/notifications/nudge";
import {
  EVENING_HOURS,
  NUDGE_HOURS,
  inWindow,
  isHabitReminderDue,
  isTaskReminderDue,
  localMoment,
  nudgeKey,
} from "@/lib/notifications/schedule";
import type { HabitSchedule } from "@/types/domain";

export interface ReminderSummary {
  users: number;
  nudges: number;
  taskReminders: number;
  habitReminders: number;
  reviews: number;
  removedSubscriptions: number;
  failedUsers: number;
}

interface ReminderHabit {
  id: string;
  user_id: string;
  name: string;
  reminder_time: string;
  last_reminded_date: string | null;
  habit_schedules: HabitSchedule[];
}

/**
 * Chamado a cada ~5 min pelo pg_cron do Supabase. Para cada usuário com dispositivo inscrito, no fuso dele:
 *  - aviso de tarefas pendentes (atrasadas e de hoje, pelo nome) em NUDGE_HOURS: 9h, 12h, 15h, 18h e 21h.
 *    Só sai se houver algo pendente; o das 9h também conta os hábitos ainda não feitos;
 *  - aviso de tarefa com horário (15 min antes), 1x por tarefa;
 *  - lembrete por hábito no horário escolhido (1x/dia, só se ainda não foi feito);
 *  - convite para a revisão semanal no domingo à noite (1x por semana).
 * Os avisos de tarefas pendentes dependem da migration 0005 (sem ela ficam desligados);
 * os recursos da 0004 são opcionais: se as colunas não existem, são ignorados.
 */
/** Dependências trocáveis nos testes. Em produção ficam no padrão: banco real e envio real. */
export interface ReminderDeps {
  db?: ReturnType<typeof createAdminClient>;
  send?: typeof sendPush;
}

export async function runReminders(now = new Date(), deps: ReminderDeps = {}): Promise<ReminderSummary> {
  const db = deps.db ?? createAdminClient();
  const send = deps.send ?? sendPush;
  const summary: ReminderSummary = {
    users: 0,
    nudges: 0,
    taskReminders: 0,
    habitReminders: 0,
    reviews: 0,
    removedSubscriptions: 0,
    failedUsers: 0,
  };

  const { data: subs, error: subsError } = await db
    .from("push_subscriptions")
    .select("user_id, endpoint, p256dh, auth");
  if (subsError) throw new Error(subsError.message);

  const subsByUser = new Map<string, StoredSubscription[]>();
  for (const sub of subs ?? []) {
    subsByUser.set(sub.user_id, [...(subsByUser.get(sub.user_id) ?? []), sub]);
  }
  const userIds = [...subsByUser.keys()];
  summary.users = userIds.length;
  if (userIds.length === 0) return summary;

  const { data: profiles, error: profilesError } = await db
    .from("profiles")
    .select("id, timezone")
    .in("id", userIds);
  if (profilesError) throw new Error(profilesError.message);

  // Último aviso de tarefas pendentes (migration 0005). Sem a coluna o aviso fica desligado,
  // em vez de repetir a cada execução do cron.
  const { data: nudgeRows, error: nudgeError } = await db
    .from("profiles")
    .select("id, last_nudge_key")
    .in("id", userIds);
  if (nudgeError) {
    console.warn("[cron/reminders] avisos de tarefas pendentes desligados (rode a migration 0005):", nudgeError.message);
  }
  const lastNudge = nudgeError
    ? null
    : new Map((nudgeRows ?? []).map((row) => [row.id, row.last_nudge_key]));

  // Janela ampla em UTC; o filtro fino por dia local é feito por usuário.
  const windowStart = addDaysISO(now.toISOString().slice(0, 10), -2);
  const windowEnd = addDaysISO(now.toISOString().slice(0, 10), 2);

  const { data: timedTasks } = await db
    .from("tasks")
    .select("id, user_id, title, due_date, due_time")
    .in("user_id", userIds)
    .eq("completed", false)
    .is("reminded_at", null)
    .not("due_time", "is", null)
    .gte("due_date", windowStart)
    .lte("due_date", windowEnd);

  // --- recursos da migration 0004 (tolerantes à ausência das colunas) ---
  const { data: reminderRows, error: reminderError } = await db
    .from("habits")
    .select("id, user_id, name, reminder_time, last_reminded_date, habit_schedules(*)")
    .in("user_id", userIds)
    .eq("active", true)
    .not("reminder_time", "is", null);
  const habitReminders = reminderError
    ? []
    : ((reminderRows ?? []) as unknown as ReminderHabit[]);

  const { data: reviewRows, error: reviewError } = await db
    .from("profiles")
    .select("id, last_review_date")
    .in("id", userIds);
  const reviewDates = new Map<string, string | null>(
    reviewError ? [] : (reviewRows ?? []).map((r) => [r.id, r.last_review_date]),
  );

  async function deliver(userId: string, payload: PushPayload): Promise<boolean> {
    let delivered = false;
    for (const sub of subsByUser.get(userId) ?? []) {
      const result = await send(sub, payload);
      if (result.status === "ok") delivered = true;
      if (result.status === "gone") {
        await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        summary.removedSubscriptions += 1;
        // Aparelho expirado: não insiste nas próximas notificações desta execução.
        subsByUser.set(
          userId,
          (subsByUser.get(userId) ?? []).filter((s) => s.endpoint !== sub.endpoint),
        );
      }
    }
    return delivered;
  }

  /** Títulos das tarefas pendentes de hoje e das atrasadas (mais antigas primeiro). */
  async function pendingTitles(userId: string, date: string) {
    const { data } = await db
      .from("tasks")
      .select("title, due_date")
      .eq("user_id", userId)
      .eq("completed", false)
      .lte("due_date", date)
      .order("due_date", { ascending: true })
      .order("due_time", { ascending: true, nullsFirst: false });
    const rows = data ?? [];
    return {
      overdue: rows.filter((t) => t.due_date < date).map((t) => t.title),
      today: rows.filter((t) => t.due_date === date).map((t) => t.title),
    };
  }

  /** Quantos hábitos programados para hoje ainda não foram feitos (resumo das 9h). */
  async function countPendingHabits(userId: string, date: string): Promise<number> {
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
    const done = new Set((doneLogs ?? []).map((l) => l.habit_id));

    return ((habits ?? []) as unknown as { id: string; habit_schedules: HabitSchedule[] }[]).filter(
      (h) => isScheduledOn(h.habit_schedules, date) && !done.has(h.id),
    ).length;
  }

  for (const profile of profiles ?? []) {
    try {
      const moment = localMoment(now, profile.timezone);

      // Lembretes de tarefas com horário
      for (const task of (timedTasks ?? []).filter((t) => t.user_id === profile.id)) {
        if (!task.due_time || !isTaskReminderDue({ due_date: task.due_date, due_time: task.due_time }, moment)) {
          continue;
        }
        const delivered = await deliver(profile.id, {
          title: `Daqui a pouco: ${task.title}`,
          body: `Hoje às ${task.due_time.slice(0, 5)}`,
          url: "/today",
          tag: `task-${task.id}`,
        });
        // Marca mesmo sem entrega bem-sucedida para não repetir a cada execução.
        await db.from("tasks").update({ reminded_at: now.toISOString() }).eq("id", task.id);
        if (delivered) summary.taskReminders += 1;
      }

      // Lembretes por hábito
      const dueHabits = habitReminders.filter(
        (h) =>
          h.user_id === profile.id &&
          h.last_reminded_date !== moment.date &&
          isHabitReminderDue(h.reminder_time, moment) &&
          isScheduledOn(h.habit_schedules, moment.date),
      );

      if (dueHabits.length > 0) {
        const ids = dueHabits.map((h) => h.id);
        const week = weekRangeOf(moment.date);

        const { data: doneToday } = await db
          .from("habit_logs")
          .select("habit_id")
          .in("habit_id", ids)
          .eq("log_date", moment.date)
          .eq("completed", true);
        const doneSet = new Set((doneToday ?? []).map((l) => l.habit_id));

        const { data: doneWeek } = await db
          .from("habit_logs")
          .select("habit_id")
          .in("habit_id", ids)
          .gte("log_date", week.start)
          .lte("log_date", moment.date)
          .eq("completed", true);
        const weekCount = new Map<string, number>();
        for (const log of doneWeek ?? []) {
          weekCount.set(log.habit_id, (weekCount.get(log.habit_id) ?? 0) + 1);
        }

        for (const habit of dueHabits) {
          const quotaTarget = isQuotaOn(habit.habit_schedules, moment.date)
            ? (activeScheduleOn(habit.habit_schedules, moment.date)?.frequency_target ?? 0)
            : 0;
          const alreadyDone =
            doneSet.has(habit.id) || (quotaTarget > 0 && (weekCount.get(habit.id) ?? 0) >= quotaTarget);

          if (!alreadyDone) {
            const delivered = await deliver(profile.id, {
              title: `Hora de: ${habit.name}`,
              body: "Toque para abrir e marcar como feito.",
              url: "/today",
              tag: `habit-${habit.id}`,
            });
            if (delivered) summary.habitReminders += 1;
          }
          // Marca em qualquer caso: evita reavaliar a cada execução do cron dentro da janela.
          await db.from("habits").update({ last_reminded_date: moment.date }).eq("id", habit.id);
        }
      }

      // Revisão semanal: domingo à noite, uma vez por semana
      if (
        reviewDates.has(profile.id) &&
        weekdayOf(moment.date) === 0 &&
        inWindow(moment.hour, EVENING_HOURS) &&
        reviewDates.get(profile.id) !== moment.date
      ) {
        const { count } = await db
          .from("habits")
          .select("id", { count: "exact", head: true })
          .eq("user_id", profile.id)
          .eq("active", true);

        if ((count ?? 0) > 0) {
          const delivered = await deliver(profile.id, {
            title: "Sua semana está pronta",
            body: "Veja como foi e o que vale ajustar na próxima.",
            url: "/review",
            tag: "routine-review",
          });
          if (delivered) summary.reviews += 1;
        }
        await db.from("profiles").update({ last_review_date: moment.date }).eq("id", profile.id);
      }

      // Tarefas pendentes nos horários de NUDGE_HOURS
      const slot = lastNudge ? nudgeSlotDue(lastNudge.get(profile.id), moment.date, moment.hour) : null;
      if (slot !== null) {
        const { overdue, today } = await pendingTitles(profile.id, moment.date);
        const habitsLeft = slot === NUDGE_HOURS[0] ? await countPendingHabits(profile.id, moment.date) : 0;
        const message = buildNudge({ slot, date: moment.date, overdue, today, habitsLeft });
        if (message && (await deliver(profile.id, { ...message, url: "/today" }))) {
          summary.nudges += 1;
        }
        // Marca o horário como tratado mesmo sem pendências ou sem entrega: não repetir a cada execução.
        await db
          .from("profiles")
          .update({ last_nudge_key: nudgeKey(moment.date, slot) })
          .eq("id", profile.id);
      }
    } catch (error) {
      // Um usuário com problema (ex.: fuso inválido) não pode impedir os avisos dos outros.
      summary.failedUsers += 1;
      console.error("[cron/reminders] falhou para um usuário:", profile.id, error);
    }
  }

  return summary;
}
