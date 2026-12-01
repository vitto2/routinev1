"use client";

import { useOptimistic, useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import type { LogResult } from "@/lib/actions/habitLogs";
import {
  queuedMessage,
  submitHabitCompletion,
  submitHabitValue,
} from "@/lib/offline/client";
import { celebrationMessage, formatStreak, type StreakUnit } from "@/lib/gamification";
import { DEFAULT_ACCENT, ICONS_BY_NAME, readableOn } from "@/lib/constants/appearance";
import { IconBadge } from "@/components/ui/icon-badge";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

const TOAST_ID = "focus-feedback";

/** Quanto soma cada toque nos hábitos de quantidade e tempo (o mesmo da tela Hoje). */
const STEP_BY_UNIT: Record<string, number> = { ml: 250, min: 15 };

export interface FocusRowProps {
  habitId: string;
  name: string;
  color: string | null;
  iconName: string | null;
  unit: StreakUnit;
  current: number;
  best: number;
  capped: boolean;
  /** texto pronto, ex.: "desde 20 de setembro" (vazio para cota e sem sequência) */
  sinceLabel: string | null;
  quota: boolean;
  weeklyDone: number;
  weeklyTarget: number;
  todayScheduled: boolean;
  todayDone: boolean;
  trackingType: string;
  todayValue: number;
  targetValue: number | null;
  targetUnit: string | null;
  dateISO: string;
  index: number;
}

/**
 * Uma linha de "Dias focados": quantos dias seguidos, desde quando, e o check de hoje
 * (ou o incremento, para hábitos de quantidade). Registrar aqui usa a mesma fila offline da
 * tela Hoje. Ao gravar, o servidor revalida a home e a sequência se atualiza sozinha.
 */
export function FocusRow(props: FocusRowProps) {
  const {
    habitId,
    name,
    color,
    iconName,
    unit,
    current,
    best,
    capped,
    sinceLabel,
    quota,
    weeklyDone,
    weeklyTarget,
    todayScheduled,
    todayDone,
    trackingType,
    todayValue,
    targetValue,
    targetUnit,
    dateISO,
    index,
  } = props;

  const [, startTransition] = useTransition();
  const [done, setDone] = useOptimistic(todayDone, (_current: boolean, next: boolean) => next);
  const [value, setValue] = useOptimistic(todayValue, (_current: number, next: number) => next);

  const accentColor = color || DEFAULT_ACCENT;
  const Icon = iconName ? ICONS_BY_NAME[iconName] : undefined;
  const measured = trackingType === "quantity" || trackingType === "time";
  const step = STEP_BY_UNIT[targetUnit ?? ""] ?? 1;
  const completedNow = measured
    ? targetValue && targetValue > 0
      ? value >= targetValue
      : value > 0
    : done;

  const unitWord = unit === "weeks" ? "semanas" : "dias";
  // Espaço não-separável entre número e unidade: "63 dias" nunca quebra em duas linhas.
  const keepTogether = (text: string) => text.replace(/(\d) /g, "$1 ");
  const subline = [
    // Hábito fora da programação de hoje não tem check: o texto diz por quê.
    !todayScheduled ? "não programado hoje" : null,
    measured ? `${value}${targetValue ? `/${targetValue}` : ""} ${targetUnit ?? ""}`.trim() : null,
    quota ? `${weeklyDone} de ${weeklyTarget} nesta semana` : sinceLabel,
    best > 0 ? `recorde ${formatStreak(best, unit)}` : null,
  ]
    .filter(Boolean)
    .map((part) => keepTogether(part as string))
    .join(" · ");

  function announce(result: LogResult, undo: () => void) {
    const message = celebrationMessage(name, result.streak.current, result.streak.unit, {
      milestone: result.milestone,
      newBest: result.newBest,
    });
    const action = { label: "Desfazer", onClick: undo };
    if (message) {
      toast.success(message.title, { id: TOAST_ID, description: message.description, duration: 6000, action });
    } else {
      toast(`Concluído: ${name}`, { id: TOAST_ID, duration: 6000, action });
    }
  }

  function commitCompletion(next: boolean, shouldAnnounce: boolean) {
    startTransition(async () => {
      setDone(next);
      try {
        const outcome = await submitHabitCompletion(habitId, dateISO, next);
        if (outcome.status === "queued") {
          toast(queuedMessage(), { id: TOAST_ID, duration: 4000 });
        } else if (outcome.status === "saved" && next && shouldAnnounce && outcome.result) {
          announce(outcome.result as LogResult, () => commitCompletion(false, false));
        }
      } catch {
        toast.error("Não foi possível atualizar");
      }
    });
  }

  function addIncrement() {
    const previous = value;
    const next = previous + step;
    const wasCompleted = targetValue && targetValue > 0 ? previous >= targetValue : previous > 0;

    startTransition(async () => {
      setValue(next);
      try {
        const outcome = await submitHabitValue(habitId, dateISO, next);
        if (outcome.status === "queued") {
          toast(queuedMessage(), { id: TOAST_ID, duration: 4000 });
        } else if (outcome.status === "saved" && outcome.result) {
          const result = outcome.result as LogResult;
          if (result.completed && !wasCompleted) {
            announce(result, () => {
              startTransition(async () => {
                setValue(previous);
                await submitHabitValue(habitId, dateISO, previous);
              });
            });
          }
        }
      } catch {
        toast.error("Não foi possível atualizar");
      }
    });
  }

  return (
    <div
      data-ui="focus-row"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className={cn(
        surfaceVariants({ padding: "none" }),
        "animate-rise flex min-h-16 items-center gap-3 py-3 pr-2 pl-4",
        completedNow && "border-transparent",
      )}
    >
      <IconBadge icon={Icon} accent={color} />

      <div className="min-w-0 flex-1">
        <p className="truncate font-medium leading-snug">{name}</p>
        {subline ? <p className="text-xs leading-snug text-muted-foreground">{subline}</p> : null}
      </div>

      <p className="shrink-0 text-right leading-none">
        <span className="block text-2xl font-bold">
          {current}
          {capped ? "+" : ""}
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">{unitWord}</span>
      </p>

      {!todayScheduled ? (
        <span className="w-10 shrink-0" aria-hidden />
      ) : measured ? (
        <button
          type="button"
          onClick={addIncrement}
          aria-label={`Adicionar ${step} ${targetUnit ?? ""} de ${name}`.replace(/\s+/g, " ")}
          className="flex h-10 shrink-0 items-center gap-1 rounded-full border border-white/50 bg-card/80 px-3 text-sm font-semibold backdrop-blur-xl transition-transform duration-150 active:scale-95 dark:border-white/10"
        >
          <Plus className="size-4" aria-hidden />
          {step} {targetUnit ?? ""}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => commitCompletion(!done, true)}
          aria-pressed={done}
          aria-label={done ? `Desmarcar ${name} de hoje` : `Marcar ${name} como feito hoje`}
          className="flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-transform duration-150 active:scale-90 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span
            data-ui="check"
            className={cn(
              "flex size-8 items-center justify-center rounded-full border-2 transition-colors duration-200",
              done ? "animate-check border-transparent" : "border-input bg-card/80",
            )}
            style={done ? { backgroundColor: accentColor, color: readableOn(accentColor) } : undefined}
          >
            {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
          </span>
        </button>
      )}
    </div>
  );
}
