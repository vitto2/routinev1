import { CalendarDays, ClipboardList, Flame, Repeat, Sparkles, TrendingUp } from "lucide-react";
import { formatDayMonthShort } from "@/lib/dates/long";
import { formatNumber } from "@/lib/format";
import { formatStreak } from "@/lib/gamification";
import type { HomeView } from "@/lib/progress/home";
import { HOME_WEEKS, periodRangeLabel } from "@/lib/progress/home";
import { BarChart } from "@/components/progress/BarChart";
import { ChallengeCard } from "@/components/progress/ChallengeCard";
import { PeriodSummary } from "@/components/progress/PeriodSummary";
import { PeriodSwitch } from "@/components/progress/PeriodSwitch";
import { ConsistencyHeatmap } from "@/components/evolution/ConsistencyHeatmap";
import { FocusHero } from "@/components/evolution/FocusHero";
import { FocusRow } from "@/components/evolution/FocusRow";
import { LightField } from "@/components/evolution/LightField";
import { EmptyState } from "@/components/layout/EmptyState";
import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow, RowChevron } from "@/components/ui/list-row";
import { Panel } from "@/components/ui/panel";
import { SectionTitle } from "@/components/ui/section-title";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

/**
 * A home de evolução: quem desenha o modelo de `buildHome`. Ordem: hábito em destaque, constância
 * do período, dias focados (com o check de hoje), evolução semanal, mapa, leitura, metas e atalhos.
 */
export function EvolutionDashboard({ view }: { view: HomeView }) {
  if (!view.hasHabits) {
    return (
      <div className="space-y-8">
        <LightField sources={[]} />
        <Header view={view} />
        <EmptyState
          icon={Repeat}
          title="Você ainda não tem hábitos."
          description="Crie o primeiro para ver aqui quantos dias seguidos você está focado nele."
          actionLabel="Criar hábito"
          actionHref="/habits/new"
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <LightField sources={view.lightSources} />
      <Header view={view} />

      <FocusHero
        item={view.hero?.item ?? null}
        color={view.hero?.color ?? null}
        iconName={view.hero?.icon ?? null}
        bestRecord={view.bestRecord}
      />

      <section className="space-y-3" aria-label="Constância no período">
        <PeriodSwitch active={view.period} basePath="/" />
        <PeriodSummary
          title={`Resumo dos últimos ${view.period} dias`}
          range={periodRangeLabel(view)}
          score={view.score}
          previous={view.previous}
          previousLabel={`${view.period} dias anteriores`}
          perfectDays={view.perfectDays}
          activeDays={view.activeDays}
          perWeek={view.perWeek}
          tasksDone={view.tasksDone}
        />
      </section>

      <section className="space-y-3" aria-labelledby="focus-list-heading">
        <SectionTitle id="focus-list-heading">Dias focados</SectionTitle>
        <div className="space-y-2">
          {view.rows.map((row, i) => {
            const { habit } = row.item;
            const { item } = row;
            return (
              <FocusRow
                key={habit.id}
                habitId={habit.id}
                name={habit.name}
                color={row.color}
                iconName={row.icon}
                unit={item.unit}
                current={item.current}
                best={item.best}
                capped={item.capped}
                sinceLabel={
                  item.unit === "days" && item.current > 0 && item.since && !item.capped
                    ? `desde ${formatDayMonthShort(item.since)}`
                    : null
                }
                quota={item.quota}
                weeklyDone={item.weekly?.done ?? 0}
                weeklyTarget={item.weekly?.target ?? 0}
                todayScheduled={item.todayScheduled}
                todayDone={item.todayDone}
                trackingType={habit.tracking_type}
                todayValue={row.todayValue}
                targetValue={habit.target_value}
                targetUnit={habit.target_unit}
                dateISO={view.today}
                index={i}
              />
            );
          })}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="evolution-heading">
        <SectionTitle id="evolution-heading">Evolução</SectionTitle>
        <BarChart
          title="Consistência por semana"
          points={view.weekly}
          trend={view.weeklyTrend}
          period="semana"
        />
        <section data-ui="heatmap-card" className={cn(surfaceVariants(), "space-y-4")}>
          <h3 className="text-sm font-semibold">Mapa das últimas {HOME_WEEKS} semanas</h3>
          <ConsistencyHeatmap columns={view.heat} />
        </section>
      </section>

      {view.insights.length > 0 ? (
        <Panel
          icon={Sparkles}
          title="Leitura"
          description={`Com base nos seus registros dos últimos ${view.period} dias.`}
        >
          <ul className="space-y-2 text-sm">
            {view.insights.map((line) => (
              <li key={line} className="flex gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {view.challenges.length > 0 ? (
        <section className="space-y-3" aria-labelledby="challenges-heading">
          <SectionTitle id="challenges-heading">Metas e desafios</SectionTitle>
          <div className="space-y-3">
            {view.challenges.map(({ habitId, name, info }, i) => (
              <ChallengeCard key={habitId} habitId={habitId} name={name} info={info} index={i} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="space-y-2">
        <ListRow
          href="/progress"
          leading={<IconBadge icon={TrendingUp} />}
          title="Análise completa"
          subtitle="Hábitos, dias da semana e tarefas em detalhe"
          trailing={<RowChevron />}
        />
        <ListRow
          href="/progress/calendar"
          leading={<IconBadge icon={CalendarDays} />}
          title="Calendário"
          subtitle="O desempenho de cada dia do mês"
          trailing={<RowChevron />}
        />
        <ListRow
          href="/review"
          leading={<IconBadge icon={ClipboardList} />}
          title="Revisão da semana"
          subtitle="Melhor dia, hábito mais difícil e sugestões"
          trailing={<RowChevron />}
        />
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {formatNumber(view.score.completed)} de {formatNumber(view.score.scheduled)} hábitos
        concluídos nos últimos {view.period} dias. Esqueceu de marcar algo? Corrija pela aba Semana.
      </p>
    </div>
  );
}

function Header({ view }: { view: HomeView }) {
  return (
    <header className="space-y-2">
      <p className="text-sm font-medium text-muted-foreground">{view.longDate}</p>
      <h1 className="font-display text-3xl font-bold tracking-tight">{view.greeting}</h1>
      {view.routine.current >= 2 ? (
        <p className="flex items-center gap-2 text-sm font-medium">
          <Flame className="size-4 text-warning" aria-hidden />
          Rotina em dia há {formatStreak(view.routine.current, "days")}
          <span className="font-normal text-muted-foreground">(80% ou mais dos hábitos)</span>
        </p>
      ) : null}
    </header>
  );
}
