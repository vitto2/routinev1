import Link from "next/link";
import { Sparkles } from "lucide-react";
import { ICONS_BY_NAME } from "@/lib/constants/appearance";
import { formatDayMonth } from "@/lib/dates/long";
import { formatStreak, type StreakUnit } from "@/lib/gamification";
import { FOCUS_STRIP_DAYS, type FocusItem } from "@/lib/progress/focus";
import { buttonVariants } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { Surface } from "@/components/ui/surface";
import { StripDots } from "@/components/evolution/StripDots";
import { cn } from "@/lib/utils";

/**
 * O número principal da home: há quantos dias seguidos você está focado no hábito de
 * maior sequência. Um só número, grande, na fonte do sistema (docs/PLANO_V3.md).
 */
export function FocusHero({
  item,
  color,
  iconName,
  bestRecord,
}: {
  item: FocusItem | null;
  /** cor do hábito, ou do pilar quando o hábito não tem a sua */
  color: string | null;
  iconName: string | null;
  /** para o estado sem sequência: o maior recorde entre os hábitos */
  bestRecord: { name: string; best: number; unit: StreakUnit } | null;
}) {
  if (!item) {
    return (
      <Surface tone="hero" className="animate-rise space-y-4" aria-labelledby="focus-title">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Foco mais longo
        </p>
        <div className="space-y-2">
          <h2 id="focus-title" className="font-display text-2xl font-bold tracking-tight">
            Nenhuma sequência em andamento
          </h2>
          <p className="text-sm text-muted-foreground">
            {bestRecord
              ? `Seu recorde é ${formatStreak(bestRecord.best, bestRecord.unit)} em ${bestRecord.name}. Marque hoje para começar a contar de novo.`
              : "Marque um hábito hoje para começar a contar os dias."}
          </p>
        </div>
        <Link href="/today" className={cn(buttonVariants({ size: "lg" }), "w-full")}>
          Ir para hoje
        </Link>
      </Surface>
    );
  }

  const Icon = (iconName && ICONS_BY_NAME[iconName]) || Sparkles;
  const days = item.current;
  const word =
    item.unit === "weeks"
      ? days === 1 ? "semana seguida" : "semanas seguidas"
      : days === 1 ? "dia seguido" : "dias seguidos";
  // Sem a data quando a janela cortou a sequência: a data seria só o início da janela.
  const since = item.since && !item.capped ? `desde ${formatDayMonth(item.since)}` : null;

  return (
    <Surface tone="hero" className="animate-rise space-y-5" aria-labelledby="focus-title" data-ui="focus-hero">
      <div className="flex items-center gap-3">
        <IconBadge icon={Icon} accent={color} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Foco mais longo
          </p>
          <h2 id="focus-title" className="truncate font-display text-lg font-bold">
            {item.habit.name}
          </h2>
        </div>
      </div>

      <div>
        <p className="text-6xl font-bold leading-none tracking-tight">
          {days}
          {item.capped ? "+" : ""}
        </p>
        <p className="mt-2 text-base font-medium">
          {word}
          {since ? <span className="font-normal text-muted-foreground"> · {since}</span> : null}
        </p>
      </div>

      {item.strip.length > 0 ? (
        <StripDots days={item.strip} label={`${item.habit.name}, últimos ${FOCUS_STRIP_DAYS} dias`} />
      ) : null}

      <dl className="grid grid-cols-2 gap-3 border-t border-border/60 pt-4 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Recorde</dt>
          <dd className="mt-0.5 font-semibold">{formatStreak(item.best, item.unit)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Próximo marco</dt>
          <dd className="mt-0.5 font-semibold">
            {item.nextMilestone
              ? `${formatStreak(item.nextMilestone, item.unit)} · faltam ${item.nextMilestone - days}`
              : "Todos os marcos"}
          </dd>
        </div>
      </dl>
    </Surface>
  );
}
