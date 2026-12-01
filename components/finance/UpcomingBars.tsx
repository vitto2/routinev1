import { monthShort } from "@/lib/dates";
import { formatBRL, formatBRLCompact } from "@/lib/format";
import { cn } from "@/lib/utils";

type Point = { month: string; cents: number };

const MAX_BAR_PX = 112;

/** Saídas previstas por mês. Só o mês da tela tem o valor em cima da barra; o total fica embaixo. */
export function UpcomingBars({ points, current }: { points: Point[]; current: string }) {
  const max = Math.max(1, ...points.map((point) => point.cents));
  const total = points.reduce((sum, point) => sum + point.cents, 0);

  return (
    <div>
      <div className="flex items-end gap-2" aria-hidden>
        {points.map((point) => {
          const selected = point.month === current;
          const height = point.cents > 0 ? Math.max(6, Math.round((point.cents / max) * MAX_BAR_PX)) : 0;
          return (
            <div key={point.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="h-4 whitespace-nowrap text-xs leading-none font-semibold text-foreground">
                {selected && point.cents > 0 ? formatBRLCompact(point.cents) : ""}
              </span>
              <div className="flex h-28 w-full items-end justify-center">
                <div
                  className={cn(
                    "w-8 rounded-t-md transition-[height] duration-500 ease-out",
                    selected ? "bg-primary" : "bg-primary/45",
                  )}
                  style={{ height }}
                />
              </div>
              <span
                className={cn(
                  "text-xs leading-none",
                  selected ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {monthShort(point.month)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Total dos 6 meses: <span className="font-semibold text-foreground">{formatBRL(total)}</span>
      </p>
      {/* Tabela equivalente para leitor de tela, dentro do sr-only (veja docs/DESIGN.md). */}
      <div className="sr-only">
        <table>
          <caption>Saídas previstas por mês</caption>
          <thead>
            <tr>
              <th scope="col">Mês</th>
              <th scope="col">Saídas</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.month}>
                <th scope="row">{monthShort(point.month)}</th>
                <td>{formatBRL(point.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
