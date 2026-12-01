import { formatDisplayDate } from "@/lib/dates";
import type { StripCell, StripState } from "@/lib/progress/period";
import { cn } from "@/lib/utils";

const STATE_LABEL: Record<StripState, string> = {
  done: "feito",
  partial: "parcial (abaixo da meta)",
  missed: "não feito",
  open: "em aberto",
  pending: "ainda hoje",
  off: "sem programação",
};

/**
 * Um ponto por dia, com as mesmas formas de StripDots (components/evolution/StripDots.tsx):
 * feito = círculo cheio · parcial = anel com leve preenchimento · não feito = anel ·
 * em aberto = anel tracejado · sem programação = traço. A cor só reforça a forma.
 */
function Dot({ state }: { state: StripState }) {
  if (state === "off") {
    return (
      <span className="flex size-3 items-center justify-center">
        <span className="size-1 rounded-full bg-muted-foreground/60" />
      </span>
    );
  }

  return (
    <span
      className={cn(
        "size-3 rounded-full border-2",
        state === "done" && "border-primary bg-primary",
        state === "partial" && "border-primary bg-primary/30",
        state === "missed" && "border-destructive/70",
        state === "open" && "border-dashed border-muted-foreground/70",
        state === "pending" && "border-dashed border-primary",
      )}
    />
  );
}

/** Pontos por linha: 7 dias numa linha; 30 em duas; 60 em três. O ponto não encolhe. */
function columnsFor(days: number) {
  if (days <= 7) return Math.max(days, 1);
  return days <= 30 ? 15 : 20;
}

export function DayStrip({ cells, label }: { cells: StripCell[]; label: string }) {
  const count = (state: StripState) => cells.filter((c) => c.state === state).length;
  const partial = count("partial");
  const summary = `${label}: ${count("done")} feitos, ${count("missed")} não feitos${partial > 0 ? `, ${partial} parciais` : ""}, ${count("off")} sem programação`;

  return (
    <div
      role="img"
      aria-label={summary}
      className="grid justify-items-center gap-y-1.5"
      style={{ gridTemplateColumns: `repeat(${columnsFor(cells.length)}, minmax(0, 1fr))` }}
    >
      {cells.map((cell) => (
        <span
          key={cell.date}
          title={`${formatDisplayDate(cell.date)}: ${STATE_LABEL[cell.state]}`}
          className="flex h-3 items-center justify-center"
        >
          <Dot state={cell.state} />
        </span>
      ))}
    </div>
  );
}

/** Legenda única, mostrada uma vez acima da lista de hábitos (as mesmas formas da faixa). */
export function DayStripLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-full border-2 border-primary bg-primary" aria-hidden />
        <span>feito</span>
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-full border-2 border-primary bg-primary/30" aria-hidden />
        <span>parcial</span>
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-full border-2 border-destructive/70" aria-hidden />
        <span>não feito</span>
      </li>
      <li className="flex items-center gap-1.5">
        <span className="size-3 rounded-full border-2 border-dashed border-muted-foreground/70" aria-hidden />
        <span>em aberto</span>
      </li>
      <li className="flex items-center gap-1.5">
        <span className="flex size-3 items-center justify-center" aria-hidden>
          <span className="size-1 rounded-full bg-muted-foreground/60" />
        </span>
        <span>sem programação</span>
      </li>
    </ul>
  );
}
