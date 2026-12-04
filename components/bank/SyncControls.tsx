"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { syncBank } from "@/lib/actions/bank";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";

/** Botão "Sincronizar agora": busca as transações novas e atualiza a tela. */
export function SyncButton({ connectionId }: { connectionId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function sync() {
    startTransition(async () => {
      const result = await settle(() => syncBank(connectionId));
      if (!result.ok) toast.error(result.message);
      else toast.success(result.message);
      router.refresh();
    });
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={sync} disabled={pending}>
      {pending ? "Sincronizando..." : "Sincronizar agora"}
    </Button>
  );
}

/** Ao abrir a revisão com a sincronização antiga, busca sozinho. Uma vez por visita, sem repetir a cada render. */
export function BankAutoSync({ connectionId }: { connectionId: string }) {
  const router = useRouter();
  const [running, setRunning] = useState(true);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    settle(() => syncBank(connectionId))
      .then((result) => {
        if (!result.ok) toast.error(result.message);
        else if (result.newCount > 0) toast.success(result.message);
      })
      .finally(() => {
        setRunning(false);
        router.refresh();
      });
  }, [connectionId, router]);

  if (!running) return null;
  return (
    <p role="status" className="text-sm text-muted-foreground">
      Buscando transações novas do banco...
    </p>
  );
}
