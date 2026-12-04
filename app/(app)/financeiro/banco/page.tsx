import Link from "next/link";
import { Landmark } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { readPluggyCredentials } from "@/lib/bank/config";
import { calendarDate } from "@/lib/bank/normalize";
import { itemStatusLabel, timeAgoLabel } from "@/lib/bank/status";
import { bankReady, getBankConnections, getBankRules } from "@/lib/data/bank";
import { getOrCreateProfile } from "@/lib/data/profile";
import { formatDisplayDate } from "@/lib/dates";
import { PageHeader } from "@/components/layout/PageHeader";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";
import { ConnectBankForm } from "@/components/bank/ConnectBankForm";
import { DisconnectBankButton } from "@/components/bank/DisconnectBankButton";
import { PluggyConnectButton } from "@/components/bank/PluggyConnectButton";
import { RulesList } from "@/components/bank/RulesList";
import { SyncButton } from "@/components/bank/SyncControls";
import { buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { SectionTitle } from "@/components/ui/section-title";

/** Conta bancária: conectar o Nubank pelo Pluggy, sincronizar e desconectar. A revisão fica em /financeiro/revisar. */
export default async function BancoPage() {
  const { supabase, user } = await requireUser();

  if (!(await bankReady(supabase))) {
    return (
      <div>
        <PageHeader title="Banco" backHref="/financeiro" />
        <FinanceUnavailable migration="0008_banco.sql" title="A conta bancária ainda não está ativa neste banco." />
      </div>
    );
  }

  const profile = await getOrCreateProfile(supabase, user.id);
  const [connections, rules] = await Promise.all([getBankConnections(supabase), getBankRules(supabase)]);
  const connection = connections[0] ?? null;
  const credentialsOk = readPluggyCredentials() !== null;

  return (
    <div className="space-y-6">
      <PageHeader title="Banco" backHref="/financeiro" />

      {!credentialsOk ? (
        <Notice icon={Landmark} tone="warning" badge="warning" role="status">
          <p className="font-semibold">Falta configurar o Pluggy.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Na Vercel, defina <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> e reimplante o app.
          </p>
        </Notice>
      ) : null}

      {connection ? (
        <Panel
          icon={Landmark}
          title={connection.institution}
          description={`${itemStatusLabel(connection.item_status)} · sincronizado ${timeAgoLabel(connection.last_synced_at)}`}
        >
          {connection.last_error ? <p className="text-sm text-destructive">{connection.last_error}</p> : null}
          {connection.consent_expires_at ? (
            <p className="text-xs text-muted-foreground">
              Autorização válida até {formatDisplayDate(calendarDate(connection.consent_expires_at, profile.timezone))}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <SyncButton connectionId={connection.id} />
            <Link href="/financeiro/revisar" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Revisar transações
            </Link>
            <DisconnectBankButton connectionId={connection.id} />
          </div>
        </Panel>
      ) : (
        <Panel
          icon={Landmark}
          title="Conectar conta"
          description="Escolha o Nubank no widget do Pluggy e autorize. A senha é digitada lá, não neste app."
        >
          {credentialsOk ? <PluggyConnectButton /> : null}
          <details className="group">
            <summary
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "cursor-pointer list-none text-muted-foreground [&::-webkit-details-marker]:hidden",
              })}
            >
              Não abriu o widget? Colar o ID da conexão
            </summary>
            <div className="mt-3">
              <ConnectBankForm />
            </div>
          </details>
        </Panel>
      )}

      <section className="space-y-3">
        <SectionTitle>Como funciona</SectionTitle>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Entram só as transações que o banco já lançou. As pendentes aparecem depois, quando liquidam.</li>
          <li>Nada vira lançamento sem a sua confirmação, na tela Revisar.</li>
          <li>Pagamentos de fatura ficam ignorados, porque as compras do cartão já entram.</li>
          <li>Quando o banco informa a parcela, ela aparece na observação do lançamento. O app não cria as parcelas futuras.</li>
          <li>Desconectar apaga as transações pendentes e as ignoradas. As que já viraram lançamento continuam guardadas, então não voltam à revisão se você reconectar a conta.</li>
        </ul>
      </section>

      {rules.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle>Descrições ignoradas sempre</SectionTitle>
          <RulesList rules={rules} />
        </section>
      ) : null}
    </div>
  );
}
