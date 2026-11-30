import { headers } from "next/headers";
import { BellRing } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { atalhoSecret, makeAtalhoToken } from "@/lib/notifications/atalho";

/**
 * Link pessoal do atalho do iPhone. A página é dinâmica (usa a sessão), então o link
 * só aparece para o próprio usuário logado.
 */
export async function AtalhoCard({ userId }: { userId: string }) {
  const secret = atalhoSecret();
  if (!secret) {
    return (
      <Panel
        icon={BellRing}
        tone="muted"
        title="Avisos pelo iPhone"
        description="Indisponível: o servidor ainda não tem a chave do atalho. Avise quem administra o app."
      />
    );
  }

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "SEU-DOMINIO";
  const link = `https://${host}/api/pendentes?token=${makeAtalhoToken(userId, secret)}`;

  return (
    <Panel
      icon={BellRing}
      tone="primary"
      title="Avisos pelo iPhone"
      description="Copie este link para o atalho do app Atalhos. O passo a passo está no guia de notificações."
    >
      <p className="break-all rounded-xl bg-muted p-3 font-mono text-xs">{link}</p>
      <p className="text-xs text-muted-foreground">
        Quem tiver este link vê suas tarefas pendentes. Trate como senha.
      </p>
    </Panel>
  );
}
