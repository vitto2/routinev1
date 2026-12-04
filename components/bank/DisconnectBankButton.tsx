"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { disconnectBank } from "@/lib/actions/bank";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/** Desconectar pede confirmação: apaga as transações do banco que ainda não viraram lançamento. */
export function DisconnectBankButton({ connectionId }: { connectionId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await settle(() => disconnectBank(connectionId));
      if (result.ok) {
        setOpen(false);
        toast.success("Conta desconectada. Os lançamentos confirmados continuam no Financeiro.");
      } else {
        toast.error(result.message);
      }
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Desconectar
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Desconectar a conta?"
        description="As transações pendentes e as ignoradas saem da revisão. Os lançamentos que você já confirmou continuam no Financeiro."
        confirmLabel="Desconectar"
        destructive
        pending={pending}
        onConfirm={confirm}
      />
    </>
  );
}
