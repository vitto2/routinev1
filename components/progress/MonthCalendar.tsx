import Link from "next/link";
import { Check, Minus, X, type LucideIcon } from "lucide-react";
import type { VariantProps } from "class-variance-authority";
import { WEEKDAY_LABELS, WEEKDAY_NAMES, formatDisplayDate, monthLabel } from "@/lib/dates";
import type { CalendarCell, DayLevel, MonthGrid } from "@/lib/progress/calendar";
import { cn } from "@/lib/utils";
import { surfaceVariants } from "@/components/ui/surface";

type Tone = VariantProps<typeof surfaceVariants>["tone"];

const LEVEL_LABEL: Record<Exclude<DayLevel, "future" | "none">, string> = {
  great: "ótimo dia",
  partial: "parcial",
  low: "baixa conclusão",
};

/** Cada faixa é um tom do Surface (vidro com luz de cor). Sem dados: vidro neutro. Futuro: rebaixado. */
const LEVEL_TONE: Record<DayLevel, Tone> = {
  great: "success",
  partial: "warning",
  low: "danger",
  none: "card",
  future: "inset",
};

/** Base de cada dia: quadrado na largura da coluna, com o número em cima e o percentual embaixo. */
const DAY_CELL = "flex h-14 w-full flex-col justify-between rounded-xl p-1.5 text-left";

function LevelIcon({ level }: { level: DayLevel }) {
  if (level === "great") return <Check className="size-3.5 text-success" strokeWidth={3} aria-hidden />;
  if (level === "partial") return <Minus className="size-3.5 text-warning" strokeWidth={3} aria-hidden />;
  if (level === "low") return <X className="size-3.5 text-destructive" strokeWidth={3} aria-hidden />;
  return null;
}

function cellLabel(cell: CalendarCell) {
  const date = formatDisplayDate(cell.date);
  if (cell.level === "future") return `${date}: dia futuro`;
  if (cell.percent === null) return `${date}: nenhum hábito de dia fixo programado. Abrir o dia`;
  const level = LEVEL_LABEL[cell.level as keyof typeof LEVEL_LABEL];
  return `${date}: ${Math.round(cell.percent * 100)}% (${cell.completed} de ${cell.scheduled} hábitos), ${level}. Abrir o dia`;
}

/** Legenda: cada faixa aparece com a mesma caixa de vidro e o ícone do estado. */
const LEGEND: { tone: Tone; icon: LucideIcon | null; iconClass: string; text: string }[] = [
  { tone: "success", icon: Check, iconClass: "text-success", text: "80% ou mais" },
  { tone: "warning", icon: Minus, iconClass: "text-warning", text: "40% a 79%" },
  { tone: "danger", icon: X, iconClass: "text-destructive", text: "menos de 40%" },
  { tone: "card", icon: null, iconClass: "", text: "sem hábitos" },
];

export function MonthCalendar({ month, grid }: { month: string; grid: MonthGrid }) {
  return (
    <div className="space-y-4">
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">Desempenho diário em {monthLabel(month)}</caption>
        <thead>
          <tr>
            {WEEKDAY_LABELS.slice(1)
              .concat(WEEKDAY_LABELS[0])
              .map((label, i) => (
                <th
                  key={label}
                  scope="col"
                  abbr={WEEKDAY_NAMES[(i + 1) % 7]}
                  className="pb-1 text-center text-xs font-semibold text-muted-foreground"
                >
                  {label}
                </th>
              ))}
          </tr>
        </thead>
        <tbody>
          {grid.weeks.map((week, wi) => (
            <tr key={wi}>
              {week.map((cell, ci) => (
                <td key={ci} className="p-0 align-top">
                  {cell === null ? null : cell.level === "future" ? (
                    <div
                      role="img"
                      aria-label={cellLabel(cell)}
                      className={cn(
                        surfaceVariants({ tone: "inset", padding: "none" }),
                        DAY_CELL,
                        "text-muted-foreground",
                      )}
                    >
                      <span className="text-sm font-semibold">{cell.day}</span>
                    </div>
                  ) : (
                    <Link
                      href={`/day/${cell.date}`}
                      aria-label={cellLabel(cell)}
                      aria-current={cell.isToday ? "date" : undefined}
                      className={cn(
                        surfaceVariants({ tone: LEVEL_TONE[cell.level], padding: "none", interactive: true }),
                        DAY_CELL,
                        cell.isToday && "border-primary ring-2 ring-primary",
                      )}
                    >
                      <span className="flex items-start justify-between gap-1">
                        <span className="text-sm font-bold leading-none">{cell.day}</span>
                        <LevelIcon level={cell.level} />
                      </span>
                      <span className="text-xs leading-none font-semibold whitespace-nowrap">
                        {cell.percent === null ? "—" : `${Math.round(cell.percent * 100)}%`}
                      </span>
                    </Link>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label="Legenda" className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        {LEGEND.map(({ tone, icon: Icon, iconClass, text }) => (
          <li key={text} className="flex items-center gap-2">
            <span
              className={cn(
                surfaceVariants({ tone, padding: "none" }),
                "flex size-8 shrink-0 items-center justify-center rounded-xl",
              )}
            >
              {Icon ? (
                <Icon className={cn("size-4", iconClass)} strokeWidth={3} aria-hidden />
              ) : (
                <span className="font-semibold" aria-hidden>
                  —
                </span>
              )}
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
