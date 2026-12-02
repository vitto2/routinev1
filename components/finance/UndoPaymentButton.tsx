"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { undoBillPayment } from "@/lib/actions/bills";
import { Button } from "@/components/ui/button";

/** Desfaz o pagamento: apaga a saída criada, e a conta volta a ficar pendente. */
export function UndoPaymentButton({ entryId }: { entryId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function undo() {
    startTransition(async () => {
      try {
        await undoBillPayment(entryId);
        toast.success("Pagamento desfeito: a conta voltou a ficar pendente");
        router.refresh();
      } catch {
        toast.error("Não foi possível desfazer. Tente de novo.");
      }
    });
  }

  return (
    <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={undo}>
      Desfazer
    </Button>
  );
}
