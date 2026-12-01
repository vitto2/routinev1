"use client";

import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { signOut } from "@/lib/actions/auth";
import { clearOfflineData, pendingStore } from "@/lib/offline/store";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

function discardMessage(waiting: number) {
  return waiting === 1
    ? "Há 1 alteração que ainda não foi enviada. Sair agora vai descartá-la. Deseja sair mesmo assim?"
    : `Há ${waiting} alterações que ainda não foram enviadas. Sair agora vai descartá-las. Deseja sair mesmo assim?`;
}

export function SignOutButton() {
  const [pending, startTransition] = useTransition();
  const [askOpen, setAskOpen] = useState(false);
  const [waitingCount, setWaitingCount] = useState(0);

  function handleSignOut() {
    // Sair precisa do servidor; offline, apagar a fila e não conseguir sair seria o pior dos mundos.
    if (!navigator.onLine) {
      toast.error("Sem conexão. Conecte-se à internet para sair da conta.");
      return;
    }

    const waiting = Object.keys(pendingStore.get()).length;
    if (waiting > 0) {
      // Há alterações ainda não enviadas: pede confirmação antes de descartá-las.
      setWaitingCount(waiting);
      setAskOpen(true);
      return;
    }
    performSignOut();
  }

  function performSignOut() {
    startTransition(async () => {
      // Privacidade: nada da conta fica guardado no aparelho depois de sair.
      await clearOfflineData();
      try {
        await signOut();
      } catch {
        toast.error("Não foi possível sair agora. Tente de novo.");
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={handleSignOut}
      >
        <LogOut aria-hidden />
        {pending ? "Saindo..." : "Sair"}
      </Button>
      <ConfirmDialog
        open={askOpen}
        onOpenChange={setAskOpen}
        title="Sair da conta?"
        description={discardMessage(waitingCount)}
        confirmLabel="Sair"
        destructive
        onConfirm={() => {
          setAskOpen(false);
          performSignOut();
        }}
      />
    </>
  );
}
