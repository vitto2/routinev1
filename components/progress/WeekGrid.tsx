import Link from "next/link";
import { Check } from "lucide-react";
import { compareISO, formatDisplayDate, WEEKDAY_LABELS, weekdayOf } from "@/lib/dates";
import { isQuotaOn, isScheduledOn } from "@/lib/scheduling";
import { cn } from "@/lib/utils";
import { surfaceVariants } from "@/components/ui/surface";
import type { HabitLog, HabitWithSchedules } from "@/types/domain";

type CellStatus = "done" | "missed" | "pending" | "not-scheduled";

function statusFor(
  habit: HabitWithSchedules,
  day: string,
  todayISODate: string,
  log: HabitLog | undefined,
): CellStatus {
  if (!isScheduledOn(habit.habit_schedules, day)) return "not-scheduled";

  const isFuture = compareISO(day, todayISODate) > 0;
  const isToday = day === todayISODate;
  const done = log?.completed ?? false;

  if (done) return "done";
  // Cota semanal: dias sem registro são só oportunidades, não falhas.
  if (isQuotaOn(habit.habit_schedules, day)) return "pending";
  if (isFuture || isToday) return "pending";
  return "missed";
}

const LABEL: Record<CellStatus, string> = {
  done: "Feito",
  missed: "Não feito",
  pending: "Em aberto",
  "not-scheduled": "Não programado",
};

/**
 * O estado está na FORMA (a mesma linguagem da tira de dias da home): feito = disco com check ·
 * não feito = anel · em aberto = anel tracejado · não programado = traço. A cor só reforça.
 */
function StatusMark({ status, size = "cell" }: { status: CellStatus; size?: "cell" | "legend" }) {
  const box = size === "cell" ? "size-5" : "size-4";

  if (status === "done") {
    return (
      <span
        aria-hidden
        className={cn("flex items-center justify-center rounded-full bg-success text-success-foreground", box)}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (status === "missed") {
    return <span aria-hidden className={cn("rounded-full border-2 border-destructive/70", box)} />;
  }
  if (status === "pending") {
    return (
      <span aria-hidden className={cn("rounded-full border-2 border-dashed border-muted-foreground", box)} />
    );
  }
  return <span aria-hidden className="h-0.5 w-2.5 rounded-full bg-muted-foreground/60" />;
}

export function WeekGrid({
  habits,
  days,
  logsByHabitAndDate,
  todayISODate,
}: {
  habits: HabitWithSchedules[];
  days: string[];
  logsByHabitAndDate: Map<string, HabitLog>;
  todayISODate: string;
}) {
  if (habits.length === 0) return null;

  return (
    <div className="space-y-3">
      <div
        data-ui="week-grid"
        className={cn(surfaceVariants({ padding: "none" }), "overflow-hidden")}
      >
        {/* Largura dada ao nome (40%) e células iguais que encolhem: o nome quebra em no máximo duas linhas. */}
        <table className="w-full table-fixed text-center">
          <colgroup>
            <col className="w-[40%]" />
            {days.map((day) => (
              <col key={day} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="py-3 pr-1.5 pl-3 text-left text-xs font-semibold text-muted-foreground">
                Hábito
              </th>
              {days.map((day) => (
                <th
                  key={day}
                  scope="col"
                  className={cn(
                    "py-3 text-xs font-semibold text-muted-foreground",
                    day === todayISODate && "bg-primary/10 text-primary",
                  )}
                >
                  {compareISO(day, todayISODate) <= 0 ? (
                    <Link
                      href={`/day/${day}`}
                      aria-label={`Abrir ${formatDisplayDate(day)}`}
                      className="block rounded-md underline-offset-4 hover:underline"
                    >
                      {WEEKDAY_LABELS[weekdayOf(day)]}
                    </Link>
                  ) : (
                    WEEKDAY_LABELS[weekdayOf(day)]
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {habits.map((habit) => (
              <tr key={habit.id} className="border-b border-border last:border-0">
                <th scope="row" className="py-2.5 pr-1.5 pl-3 text-left text-sm leading-snug font-medium">
                  <span className="break-words">{habit.name}</span>
                </th>
                {days.map((day) => {
                  const status = statusFor(
                    habit,
                    day,
                    todayISODate,
                    logsByHabitAndDate.get(`${habit.id}:${day}`),
                  );
                  const isFuture = compareISO(day, todayISODate) > 0;
                  return (
                    <td
                      key={day}
                      aria-label={status === "not-scheduled" || isFuture ? LABEL[status] : undefined}
                      className={cn("p-0", day === todayISODate && "bg-primary/10")}
                    >
                      {status !== "not-scheduled" && !isFuture ? (
                        <Link
                          href={`/day/${day}`}
                          aria-label={`${LABEL[status]}, ${habit.name}, ${formatDisplayDate(day)}. Abrir o dia`}
                          className="flex h-12 items-center justify-center rounded-md transition-colors hover:bg-accent"
                        >
                          <StatusMark status={status} />
                        </Link>
                      ) : (
                        <span className={cn("flex h-12 items-center justify-center", isFuture && "opacity-40")}>
                          <StatusMark status={status} />
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-2 px-1 text-xs text-muted-foreground">
        {(["done", "missed", "pending", "not-scheduled"] as const).map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <StatusMark status={status} size="legend" />
            {LABEL[status].toLowerCase()}
          </li>
        ))}
      </ul>
    </div>
  );
}
