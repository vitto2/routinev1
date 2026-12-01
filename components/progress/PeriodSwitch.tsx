import Link from "next/link";
import { cn } from "@/lib/utils";

export const PERIODS = [7, 30, 60] as const;
export type PeriodDays = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: PeriodDays = 30;

export function parsePeriod(value: string | undefined): PeriodDays {
  const n = Number(value);
  return (PERIODS as readonly number[]).includes(n) ? (n as PeriodDays) : DEFAULT_PERIOD;
}

/** Seletor do período do resumo (links: a página é renderizada no servidor). */
export function PeriodSwitch({
  active,
  basePath = "/progress",
}: {
  active: PeriodDays;
  /** rota que recebe o `?p=`: "/" na home de evolução, "/progress" na análise */
  basePath?: string;
}) {
  return (
    <nav
      aria-label="Período do resumo"
      data-ui="segmented-switch"
      className="grid grid-cols-3 gap-1 rounded-2xl border border-white/30 bg-muted/60 p-1 backdrop-blur-xl dark:border-white/10"
    >
      {PERIODS.map((days) => {
        const isActive = days === active;
        return (
          <Link
            key={days}
            href={days === DEFAULT_PERIOD ? basePath : `${basePath}?p=${days}`}
            aria-current={isActive ? "page" : undefined}
            scroll={false}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold transition-[background-color,color,box-shadow] duration-200",
              isActive
                ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {days} dias
          </Link>
        );
      })}
    </nav>
  );
}
