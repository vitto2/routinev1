import { Wallet } from "lucide-react";
import { Notice } from "@/components/ui/notice";

/** Aparece enquanto a migração 0006 não foi executada no Supabase. O resto do app segue normal. */
export function FinanceUnavailable() {
  return (
    <Notice icon={Wallet} tone="warning" badge="warning" role="status">
      <p className="font-semibold">O Financeiro ainda não está ativo neste banco.</p>
      <p className="mt-1 text-sm text-muted-foreground">
        No Supabase, abra o SQL Editor e rode o arquivo <code>supabase/migrations/0006_financeiro.sql</code>. O
        restante do app segue funcionando normalmente.
      </p>
    </Notice>
  );
}
