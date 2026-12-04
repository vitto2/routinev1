"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { connectBank, startBankConnection } from "@/lib/actions/bank";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";

// O pacote escreve em `window` ao ser carregado, então entra só no navegador, quando o usuário clica.
const PluggyConnect = dynamic(() => import("react-pluggy-connect").then((mod) => mod.PluggyConnect), { ssr: false });

/**
 * Abre o widget do Pluggy para conectar a conta. O ID da conexão chega pelo próprio widget, então não precisa ser colado.
 * O modal vai para o `body`: o painel de vidro cria um contexto próprio, e o modal ficaria preso dentro dele.
 */
export function PluggyConnectButton() {
  const router = useRouter();
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [opening, startOpening] = useTransition();
  const [saving, startSaving] = useTransition();

  function open() {
    startOpening(async () => {
      const result = await settle(() => startBankConnection());
      if (result.ok) setConnectToken(result.connectToken);
      else toast.error(result.message);
    });
  }

  // Não fecha o widget aqui: ele mostra o resultado e fecha. O fechamento (onClose) é que limpa o token.
  function onSuccess({ item }: { item: { id: string } }) {
    startSaving(async () => {
      const result = await settle(() => connectBank({ itemId: item.id }));
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      router.refresh();
    });
  }

  // A mensagem do Pluggy serve para depurar; a tela mostra um texto em português.
  function onError(error: { message: string }) {
    console.error("[banco] widget", error.message);
    toast.error("A conexão não foi concluída. Tente de novo.");
  }

  // Sem isto, uma falha ao abrir o widget deixa o botão travado até recarregar a página.
  function onLoadError(error: Error) {
    console.error("[banco] widget", error.message);
    setConnectToken(null);
    toast.error("Não foi possível abrir o widget do Pluggy. Tente de novo.");
  }

  function onClose() {
    setConnectToken(null);
  }

  const busy = opening || saving || connectToken !== null;

  return (
    <>
      <Button type="button" onClick={open} disabled={busy}>
        {saving ? "Conectando..." : opening ? "Abrindo..." : "Conectar pelo Pluggy"}
      </Button>
      {connectToken
        ? createPortal(
            <PluggyConnect
              connectToken={connectToken}
              onSuccess={onSuccess}
              onError={onError}
              onLoadError={onLoadError}
              onClose={onClose}
            />,
            document.body,
          )
        : null}
    </>
  );
}
