import Link from "next/link";
import { cn } from "@/lib/utils";
import { surfaceVariants } from "@/components/ui/surface";

export const PERIODS = [7, 30, 60] as const;
export type PeriodDays = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: PeriodDays = 30;

export function parsePeriod(value: string | undefined): PeriodDays {
  const n = Number(value);
  return (PERIODS as readonly number[]).includes(n) ? (n as PeriodDays) : DEFAULT_PERIOD;
}

/**
 * Seletor do período do resumo (links: a página é renderizada no servidor). É o mesmo na home de
 * evolução e na análise: a trilha é um vidro rebaixado e o período escolhido é uma pílula de
 * vidro com um toque de Iris, sem fundo sólido.
 */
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
      className={cn(surfaceVariants({ tone: "inset", padding: "none" }), "grid grid-cols-3 gap-1 p-1")}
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
              "flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold outline-none transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50",
              isActive
                ? "glass border-white/50 bg-gradient-to-br from-primary/15 to-primary/15 text-primary dark:border-white/10"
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
