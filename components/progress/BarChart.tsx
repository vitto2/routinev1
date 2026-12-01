import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { SeriesPoint, Trend } from "@/lib/progress/series";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { surfaceVariants } from "@/components/ui/surface";

const pct = (value: number) => Math.round(value * 100);

function TrendNote({ trend, period }: { trend: Trend; period: "semana" | "mês" }) {
  const per = period === "semana" ? "por semana" : "por mês";
  const raw = Math.abs(trend.pointsPerPeriod);
  const abs = formatNumber(raw);
  const pointsWord = raw === 1 ? "ponto" : "pontos";

  if (trend.direction === "unknown") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Minus className="size-3.5 shrink-0" aria-hidden />
        Dados insuficientes para uma tendência
      </p>
    );
  }
  if (trend.direction === "flat") {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <Minus className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        Estável
      </p>
    );
  }
  if (trend.direction === "up") {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        <TrendingUp className="size-3.5 shrink-0 text-success" aria-hidden />
        Em alta: +{abs} {pointsWord} {per}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
      <TrendingDown className="size-3.5 shrink-0 text-warning" aria-hidden />
      Em queda: -{abs} {pointsWord} {per}
    </p>
  );
}

/**
 * Barras de consistência por período (regras em docs/DESIGN.md, "Gráficos"):
 * - barra de até 24 px, ponta arredondada e base reta, crescendo da linha de base;
 * - grade só com linhas sólidas e finas (sem tracejado);
 * - rótulo de valor só na barra atual e na melhor: o resto fica na dica e na tabela;
 * - cada coluna inteira é a área de toque e tem dica ao passar o mouse ou ao receber foco;
 * - tabela equivalente, para leitor de tela.
 */
export function BarChart({
  title,
  points,
  trend,
  period,
  footnote,
}: {
  title: string;
  points: SeriesPoint[];
  trend?: Trend;
  period: "semana" | "mês";
  /** texto abaixo do gráfico no lugar da legenda padrão (ex.: o melhor dia) */
  footnote?: string;
}) {
  const hasData = points.some((p) => p.percent !== null);
  const last = points.length - 1;

  let bestIndex = -1;
  points.forEach((p, i) => {
    if (p.percent === null) return;
    if (bestIndex < 0 || p.percent > (points[bestIndex].percent ?? -1)) bestIndex = i;
  });
  const labelled = new Set([last, bestIndex].filter((i) => i >= 0 && points[i].percent !== null));
  // Com muitas colunas, o eixo mostra só alguns rótulos (início, a cada três e o atual).
  const showAxisLabel = (i: number) => points.length <= 8 || i % 3 === 0 || i === last;

  return (
    <section data-ui="bar-chart" className={cn(surfaceVariants(), "space-y-4")}>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        {trend ? <TrendNote trend={trend} period={period} /> : null}
      </div>

      {hasData ? (
        <>
          <div className="relative h-36 pt-5">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-5 bottom-0">
              <div className="absolute inset-x-0 top-0 h-px bg-border/60" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-border/60" />
              <div className="absolute inset-x-0 bottom-0 h-px bg-border" />
            </div>

            <div className="relative flex h-full items-end gap-0.5">
              {points.map((p, i) => {
                const height = p.percent === null ? 0 : Math.max(pct(p.percent), 3);
                const edge =
                  i === 0 ? "left-0" : i === last ? "right-0" : "left-1/2 -translate-x-1/2";
                const description = `${p.detail}: ${
                  p.percent === null
                    ? "sem hábitos programados"
                    : `${pct(p.percent)}%, ${p.completed} de ${p.scheduled}`
                }${p.partial ? ", em andamento" : ""}`;

                return (
                  <div
                    key={p.key}
                    tabIndex={0}
                    aria-label={description}
                    className="group relative flex h-full min-w-0 flex-1 items-end justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <div
                      className={cn(
                        "w-full max-w-6 rounded-t-sm transition-[height] duration-500 ease-out",
                        p.percent === null
                          ? "h-0.5 rounded-none bg-muted-foreground/40"
                          : p.partial
                            ? "bg-primary/35"
                            : "bg-primary",
                      )}
                      style={p.percent === null ? undefined : { height: `${height}%` }}
                    />

                    {labelled.has(i) && p.percent !== null ? (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute text-xs font-semibold leading-none"
                        style={{ bottom: `calc(${height}% + 4px)` }}
                      >
                        {pct(p.percent)}%
                      </span>
                    ) : null}

                    <span
                      aria-hidden
                      className={cn(
                        "glass pointer-events-none absolute bottom-full z-10 mb-2 hidden whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs group-hover:block group-focus:block",
                        edge,
                      )}
                    >
                      <span className="font-semibold">
                        {p.percent === null ? "—" : `${pct(p.percent)}%`}
                      </span>{" "}
                      <span className="text-muted-foreground">{p.detail}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rótulo centralizado na coluna, sem cortar: ele pode passar da largura da coluna. */}
          <div className="mt-2 flex h-4 gap-0.5">
            {points.map((p, i) => (
              <span key={p.key} aria-hidden className="relative min-w-0 flex-1">
                {showAxisLabel(i) ? (
                  <span
                    className={cn(
                      "absolute top-0 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs leading-none text-muted-foreground",
                      p.partial && "font-semibold text-foreground",
                    )}
                  >
                    {p.label}
                  </span>
                ) : null}
              </span>
            ))}
          </div>

          {points.some((p) => p.partial) ? (
            <p className="text-xs text-muted-foreground">
              Barra esmaecida: {period} em andamento, fora da tendência.
            </p>
          ) : null}
          {footnote ? <p className="text-sm text-foreground">{footnote}</p> : null}

          {/* O sr-only fica no div: uma tabela com células em nowrap ignora a largura de 1 px e estoura a tela. */}
          <div className="sr-only">
            <table>
              <caption>{title}</caption>
              <thead>
                <tr>
                  <th scope="col">Período</th>
                  <th scope="col">Concluídos</th>
                  <th scope="col">Programados</th>
                  <th scope="col">Consistência</th>
                </tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.key}>
                    <th scope="row">
                      {p.detail}
                      {p.partial ? " (em andamento)" : ""}
                    </th>
                    <td>{p.completed}</td>
                    <td>{p.scheduled}</td>
                    <td>{p.percent === null ? "sem hábitos programados" : `${pct(p.percent)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Os gráficos aparecem assim que você registrar seus primeiros hábitos.
        </p>
      )}
    </section>
  );
}
