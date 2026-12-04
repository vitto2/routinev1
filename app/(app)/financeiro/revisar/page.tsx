import Link from "next/link";
import { Landmark } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { readPluggyCredentials } from "@/lib/bank/config";
import { isStale, timeAgoLabel } from "@/lib/bank/status";
import { bankReady, getBankConnections, getBankReview } from "@/lib/data/bank";
import { PageHeader } from "@/components/layout/PageHeader";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";
import { IgnoredList } from "@/components/bank/IgnoredList";
import { ReviewRow } from "@/components/bank/ReviewRow";
import { BankAutoSync, SyncButton } from "@/components/bank/SyncControls";
import { Notice } from "@/components/ui/notice";
import { SectionTitle } from "@/components/ui/section-title";

/** Revisão: cada transação importada vira lançamento só depois da sua confirmação. */
export default async function RevisarPage() {
  const { supabase } = await requireUser();

  if (!(await bankReady(supabase))) {
    return (
      <div>
        <PageHeader title="Revisar" backHref="/financeiro" />
        <FinanceUnavailable migration="0008_banco.sql" title="A conta bancária ainda não está ativa neste banco." />
      </div>
    );
  }

  const connection = (await getBankConnections(supabase))[0] ?? null;
  if (!connection) {
    return (
      <div className="space-y-6">
        <PageHeader title="Revisar" backHref="/financeiro" />
        <Notice icon={Landmark} tone="inset" badge="muted" role="status">
          <p className="font-semibold">Nenhuma conta conectada.</p>
          <p className="mt-1 text-sm text-muted-foreground">Conecte o Nubank para importar as transações.</p>
          <Link href="/financeiro/banco" className="mt-2 inline-block text-sm font-medium text-primary">
            Conectar conta
          </Link>
        </Notice>
      </div>
    );
  }

  const autoSync = readPluggyCredentials() !== null && isStale(connection.last_synced_at);
  const { items, ignored } = await getBankReview(supabase);

  return (
    <div className="space-y-6">
      <PageHeader title="Revisar" backHref="/financeiro" action={<SyncButton connectionId={connection.id} />} />

      <p className="text-sm text-muted-foreground">
        {connection.institution} · sincronizado {timeAgoLabel(connection.last_synced_at)}
      </p>

      {autoSync ? <BankAutoSync connectionId={connection.id} /> : null}

      {connection.last_error ? (
        <Notice icon={Landmark} tone="warning" badge="warning" role="status">
          <p className="font-semibold">A última sincronização falhou.</p>
          <p className="mt-1 text-sm text-muted-foreground">{connection.last_error}</p>
        </Notice>
      ) : null}

      {items.length === 0 ? (
        <Notice icon={Landmark} tone="success" badge="success" role="status">
          <p className="font-semibold">Nada para revisar.</p>
          <p className="mt-1 text-sm text-muted-foreground">As transações novas aparecem aqui depois de sincronizar.</p>
        </Notice>
      ) : (
        <section className="space-y-3">
          <SectionTitle>Para revisar ({items.length})</SectionTitle>
          <ul className="space-y-2">
            {items.map(({ tx, candidate }) => (
              <ReviewRow key={tx.id} tx={tx} candidate={candidate} />
            ))}
          </ul>
        </section>
      )}

      {ignored.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle>Ignoradas ({ignored.length})</SectionTitle>
          <IgnoredList items={ignored} />
        </section>
      ) : null}
    </div>
  );
}
