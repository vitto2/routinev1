import { ArrowDownLeft, ArrowUpRight, type LucideIcon } from "lucide-react";
import { IconBadge, type IconBadgeTone } from "@/components/ui/icon-badge";
import { surfaceVariants } from "@/components/ui/surface";
import type { MonthSummary } from "@/lib/finance/summary";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Saldo do mês em destaque, com entradas e saídas em linhas inteiras (o valor nunca corta). */
export function BalanceHero({ summary }: { summary: MonthSummary }) {
  const positive = summary.balanceCents >= 0;

  return (
    <section data-ui="finance-hero" className={cn(surfaceVariants({ tone: "hero", padding: "md" }), "space-y-4")}>
      <div>
        <p className="text-sm font-medium text-muted-foreground">Saldo do mês</p>
        <p className={cn("mt-1 text-3xl font-bold tracking-tight", positive ? "text-foreground" : "text-destructive")}>
          {formatBRL(summary.balanceCents)}
        </p>
      </div>
      <div className="space-y-2">
        <Row icon={ArrowUpRight} tone="success" label="Entradas" value={formatBRL(summary.incomeCents)} />
        <Row icon={ArrowDownLeft} tone="warning" label="Saídas" value={formatBRL(summary.expenseCents)} />
      </div>
    </section>
  );
}

function Row({ icon, tone, label, value }: { icon: LucideIcon; tone: IconBadgeTone; label: string; value: string }) {
  return (
    <div className={cn(surfaceVariants({ tone: "inset", padding: "md" }), "flex items-center gap-3")}>
      <IconBadge icon={icon} tone={tone} size="sm" />
      <p className="min-w-0 flex-1 font-medium">{label}</p>
      <p className="shrink-0 font-semibold tabular-nums">{value}</p>
    </div>
  );
}
