import { Clock3, Moon, Sun, Sunrise, type LucideIcon } from "lucide-react";
import { PERIOD_BY_VALUE } from "@/lib/constants/routines";
import type { RoutinePeriod } from "@/types/database.types";
import { cn } from "@/lib/utils";
import { IconBadge } from "@/components/ui/icon-badge";

const ICONS: Record<RoutinePeriod, LucideIcon> = {
  morning: Sunrise,
  afternoon: Sun,
  evening: Moon,
  custom: Clock3,
};

/**
 * Cabeçalho de um bloco de hábitos no Hoje: [ícone 32] [nome da rotina] [Agora] [andamento].
 * O período só aparece quando é diferente do nome: a rotina "Manhã" no período da manhã não repete a palavra.
 */
export function RoutineHeader({
  name,
  period,
  done,
  total,
  isNow,
}: {
  name: string;
  period: RoutinePeriod | null;
  done: number;
  total: number;
  isNow: boolean;
}) {
  const Icon = period ? ICONS[period] : Clock3;
  const complete = total > 0 && done === total;
  const periodLabel = period ? PERIOD_BY_VALUE[period].label : null;
  const showPeriod = periodLabel !== null && periodLabel.toLowerCase() !== name.toLowerCase();

  return (
    <div data-ui="routine-header" className="flex min-h-8 items-center gap-3">
      {/* Os blocos que não são o atual têm a mesma caixa de ícone, em tom de vidro (o cinza sólido sumia sobre o fundo). */}
      <IconBadge icon={Icon} size="sm" tone={isNow ? "primary" : "muted"} className={isNow ? undefined : "bg-background/60"} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
        <h3 className="text-base leading-snug font-semibold">{name}</h3>
        {showPeriod ? <span className="text-xs text-muted-foreground">{periodLabel}</span> : null}
        {isNow ? (
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
            Agora
          </span>
        ) : null}
      </div>
      <span
        className={cn("shrink-0 text-xs font-semibold", complete ? "text-success" : "text-muted-foreground")}
        aria-label={`${done} de ${total} concluídos`}
      >
        {done}/{total}
      </span>
    </div>
  );
}
