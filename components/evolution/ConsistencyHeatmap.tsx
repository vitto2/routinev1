import { formatDayMonth, formatLongDate, formatMonthShort } from "@/lib/dates/long";
import { addDaysISO } from "@/lib/dates";
import { heatLevel, type HeatCell } from "@/lib/progress/evolution";
import { cn } from "@/lib/utils";

/** Segunda a domingo, na mesma ordem das linhas da grade. */
const WEEKDAY_LETTER = ["S", "T", "Q", "Q", "S", "S", "D"];

/** Escala sequencial de uma cor só (Iris), do vazio ao tudo feito. Índice = nível. */
const LEVEL_CLASS = ["bg-muted", "bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"];

const pct = (value: number) => Math.round(value * 100);

function cellTitle(cell: HeatCell): string {
  const day = formatLongDate(cell.date);
  if (cell.future) return `${day}: ainda não chegou`;
  if (cell.scheduled === 0) return `${day}: nenhum hábito programado`;
  return `${day}: ${cell.completed} de ${cell.scheduled} feitos (${pct(cell.percent ?? 0)}%)`;
}

/**
 * Mapa de constância dos últimos dias: uma célula por dia, colunas são semanas (segunda a
 * domingo). Cor = quanto você fez daquele dia. Legenda de escala, dica por célula e uma tabela
 * equivalente para leitor de tela (docs/PLANO_V3.md).
 */
export function ConsistencyHeatmap({ columns }: { columns: HeatCell[][] }) {
  const past = columns.flat().filter((cell) => !cell.future && cell.scheduled > 0);
  const totalDone = past.reduce((sum, cell) => sum + cell.completed, 0);
  const totalScheduled = past.reduce((sum, cell) => sum + cell.scheduled, 0);
  const summary = `Constância de ${columns.length} semanas: ${totalDone} de ${totalScheduled} hábitos feitos`;

  // Rótulo de mês na primeira semana que começa nos primeiros 7 dias do mês.
  const monthLabels = columns.map((col) =>
    Number(col[0].date.slice(8, 10)) <= 7 ? formatMonthShort(col[0].date) : "",
  );

  return (
    <figure className="space-y-3">
      <div className="grid grid-cols-12 gap-0.5 pl-6 text-xs text-muted-foreground">
        {monthLabels.map((label, i) => (
          <span key={i} aria-hidden className="truncate leading-none">
            {label}
          </span>
        ))}
      </div>

      <div className="flex items-stretch gap-1.5">
        <div aria-hidden className="grid grid-rows-7 gap-0.5 text-xs leading-none text-muted-foreground">
          {WEEKDAY_LETTER.map((letter, i) => (
            <span key={i} className="flex items-center">
              {letter}
            </span>
          ))}
        </div>

        <div role="img" aria-label={summary} className="min-w-0 flex-1">
          <div className="grid aspect-[12/7] auto-cols-fr grid-flow-col grid-rows-7 gap-0.5">
            {columns.map((col) =>
              col.map((cell) => {
                const level = heatLevel(cell.percent);
                const isOff = !cell.future && cell.scheduled === 0;
                return (
                  <span
                    key={cell.date}
                    title={cellTitle(cell)}
                    className={cn(
                      "relative rounded-sm",
                      cell.future ? "bg-transparent" : isOff ? "bg-transparent" : LEVEL_CLASS[level],
                    )}
                  >
                    {isOff ? (
                      <span className="absolute inset-0 m-auto size-1 rounded-full bg-muted-foreground/60" />
                    ) : null}
                  </span>
                );
              }),
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
        <span>Menos</span>
        {LEVEL_CLASS.map((className, i) => (
          <span key={i} aria-hidden className={cn("size-3 rounded-sm", className)} />
        ))}
        <span>Mais</span>
      </div>

      {/* sr-only no div: a tabela sozinha estouraria a largura da tela (ver BarChart). */}
      <div className="sr-only">
      <table>
        <caption>Constância por semana</caption>
        <thead>
          <tr>
            <th scope="col">Semana</th>
            <th scope="col">Feitos</th>
            <th scope="col">Programados</th>
            <th scope="col">Consistência</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((col) => {
            const days = col.filter((cell) => !cell.future);
            const done = days.reduce((sum, cell) => sum + cell.completed, 0);
            const scheduled = days.reduce((sum, cell) => sum + cell.scheduled, 0);
            const monday = col[0].date;
            const sunday = addDaysISO(monday, 6);
            return (
              <tr key={monday}>
                <th scope="row">
                  {formatDayMonth(monday)} a {formatDayMonth(sunday)}
                </th>
                <td>{done}</td>
                <td>{scheduled}</td>
                <td>{scheduled === 0 ? "sem hábitos programados" : `${pct(done / scheduled)}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </figure>
  );
}
