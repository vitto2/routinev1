"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { deleteFinanceEntry } from "@/lib/actions/finance";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/** Excluir um lançamento depois de confirmar num diálogo de vidro. */
export function DeleteFinanceButton({ id, parcelado }: { id: string; parcelado: boolean }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [pending, startTransition] = useTransition();

  function remove() {
    setAsk(false);
    startTransition(async () => {
      try {
        await deleteFinanceEntry(id);
        toast.success("Lançamento excluído");
        router.push("/financeiro");
        router.refresh();
      } catch {
        toast.error("Não foi possível excluir. Tente de novo.");
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
        disabled={pending}
        onClick={() => setAsk(true)}
      >
        <Trash2 className="size-4" aria-hidden />
        Excluir lançamento
      </Button>
      <ConfirmDialog
        open={ask}
        onOpenChange={setAsk}
        title="Excluir este lançamento?"
        description={
          parcelado
            ? "As parcelas que faltam saem da projeção. Essa ação não pode ser desfeita."
            : "Essa ação não pode ser desfeita."
        }
        confirmLabel="Excluir"
        destructive
        pending={pending}
        onConfirm={remove}
      />
    </>
  );
}
