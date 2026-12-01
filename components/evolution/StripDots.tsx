import { formatDayMonth } from "@/lib/dates/long";
import type { FocusDay, FocusDayState } from "@/lib/progress/focus";
import { cn } from "@/lib/utils";

const STATE_LABEL: Record<FocusDayState, string> = {
  done: "feito",
  partial: "parcial",
  missed: "não feito",
  pending: "ainda hoje",
  off: "sem programação",
};

/**
 * Um ponto por dia. O estado está na FORMA, a cor só reforça:
 * cheio = feito · anel = não feito · anel tracejado = hoje ainda em aberto ·
 * anel com leve preenchimento = parcial · traço pequeno = sem programação.
 */
function Dot({ state }: { state: FocusDayState }) {
  if (state === "off") return <span className="size-1 rounded-full bg-muted-foreground/60" />;

  return (
    <span
      className={cn(
        "size-3 rounded-full border-2",
        state === "done" && "border-primary bg-primary",
        state === "partial" && "border-primary bg-primary/30",
        state === "missed" && "border-destructive/70",
        state === "pending" && "border-dashed border-primary",
      )}
    />
  );
}

export function StripDots({ days, label }: { days: FocusDay[]; label: string }) {
  const count = (state: FocusDayState) => days.filter((d) => d.state === state).length;
  const summary = `${label}: ${count("done")} feitos, ${count("missed")} não feitos${
    count("pending") > 0 ? ", hoje ainda em aberto" : ""
  }`;

  return (
    <div role="img" aria-label={summary} className="flex items-center gap-1.5">
      {days.map((day) => (
        <span
          key={day.date}
          title={`${formatDayMonth(day.date)}: ${STATE_LABEL[day.state]}`}
          className="flex size-3 items-center justify-center"
        >
          <Dot state={day.state} />
        </span>
      ))}
    </div>
  );
}
