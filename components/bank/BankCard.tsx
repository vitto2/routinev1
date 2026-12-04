import Link from "next/link";
import { Landmark } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { pluralize } from "@/lib/format";

/** Resumo da conta bancária no topo do Financeiro: o que falta revisar e quando foi a última sincronização. */
export function BankCard({
  ready,
  connection,
  pending,
}: {
  ready: boolean;
  connection: { institution: string; lastSync: string } | null;
  pending: number;
}) {
  if (!ready) {
    return (
      <Notice icon={Landmark} tone="inset" badge="muted" role="status">
        <p className="font-semibold">A conta bancária ainda não está ativa neste banco.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          No Supabase, rode <code>supabase/migrations/0008_banco.sql</code>. O restante do Financeiro segue normal.
        </p>
      </Notice>
    );
  }

  if (!connection) {
    return (
      <Panel icon={Landmark} title="Conta bancária" description="Importe as transações do Nubank e revise antes de lançar.">
        <Link href="/financeiro/banco" className={buttonVariants({ variant: "outline" })}>
          Conectar conta
        </Link>
      </Panel>
    );
  }

  return (
    <Panel
      icon={Landmark}
      tone={pending > 0 ? "warning" : undefined}
      title={connection.institution}
      description={`Sincronizado ${connection.lastSync}`}
    >
      <p className="text-sm font-medium">
        {pending > 0 ? pluralize(pending, "transação para revisar", "transações para revisar") : "Nada para revisar"}
      </p>
      <div className="flex flex-wrap gap-2">
        {pending > 0 ? (
          <Link href="/financeiro/revisar" className={buttonVariants({ size: "sm" })}>
            Revisar
          </Link>
        ) : null}
        <Link href="/financeiro/banco" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Gerenciar
        </Link>
      </div>
    </Panel>
  );
}
