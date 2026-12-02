import Link from "next/link";
import { Plus, Receipt } from "lucide-react";
import { PayBillButton } from "@/components/finance/PayBillButton";
import { buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { dueLabel, pendingTotals, type PendingItem } from "@/lib/finance/bills";
import { formatBRL, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

const LABEL_TONE = {
  danger: "text-destructive",
  warning: "text-warning",
  muted: "text-muted-foreground",
} as const;

/** Mostra no topo do Financeiro o que ainda não foi pago: vencidas primeiro, depois o que vence logo. */
export function PendingBillsCard({
  ready,
  hasBills,
  items,
  today,
}: {
  ready: boolean;
  hasBills: boolean;
  items: PendingItem[];
  today: string;
}) {
  if (!ready) {
    return (
      <Notice icon={Receipt} tone="warning" badge="warning" role="status">
        <p className="font-semibold">As contas pendentes ainda não estão ativas neste banco.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          No Supabase, rode o arquivo <code>supabase/migrations/0007_contas_pendentes.sql</code>. O restante do
          Financeiro segue normal.
        </p>
      </Notice>
    );
  }

  if (!hasBills) {
    return (
      <Panel icon={Receipt} title="Contas pendentes" description="Cadastre contas fixas e avulsas para não esquecer nenhuma.">
        <Link href="/financeiro/contas/nova" className={buttonVariants({ variant: "outline" })}>
          <Plus className="size-4" aria-hidden />
          Cadastrar conta
        </Link>
      </Panel>
    );
  }

  if (items.length === 0) {
    return (
      <Notice icon={Receipt} tone="success" badge="success" role="status">
        <p className="font-semibold">Tudo em dia.</p>
        <p className="text-sm text-muted-foreground">Nenhuma conta pendente agora.</p>
      </Notice>
    );
  }

  const totals = pendingTotals(items);
  const shown = items.slice(0, 4);

  return (
    <Panel
      icon={Receipt}
      tone={totals.overdueCount > 0 ? "danger" : "warning"}
      title="Contas pendentes"
      description={`${formatBRL(totals.cents)} em aberto`}
      aside={
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-sm font-semibold tabular-nums">{totals.count}</span>
      }
    >
      {totals.overdueCount > 0 ? (
        <p className="text-sm font-medium text-destructive">
          {pluralize(totals.overdueCount, "conta vencida", "contas vencidas")}
        </p>
      ) : null}

      <ul className="divide-y divide-border/60">
        {shown.map((item) => {
          const label = dueLabel(item);
          return (
            <li key={`${item.bill.id}-${item.period}`} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{item.bill.description}</p>
                <p className={cn("text-xs", LABEL_TONE[label.tone])}>{label.text}</p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatBRL(item.cents)}</span>
              <PayBillButton
                billId={item.bill.id}
                period={item.period}
                description={item.bill.description}
                amountCents={item.cents}
                paymentMethod={item.bill.payment_method}
                today={today}
              />
            </li>
          );
        })}
      </ul>

      <Link href="/financeiro/contas" className="inline-block text-sm font-medium text-primary">
        {items.length > shown.length ? `Ver todas (${items.length})` : "Gerenciar contas"}
      </Link>
    </Panel>
  );
}
