"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { deleteRoutine } from "@/lib/actions/routines";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/** Excluir a rotina. Fica no fim da tela de edição, como o "Arquivar pilar". */
export function DeleteRoutineButton({
  routineId,
  routineName,
}: {
  routineId: string;
  routineName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [askOpen, setAskOpen] = useState(false);

  function perform() {
    startTransition(async () => {
      try {
        await deleteRoutine(routineId);
        toast.success("Rotina excluída");
        router.push("/routines");
        router.refresh();
      } catch {
        toast.error("Não foi possível excluir a rotina.");
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="text-destructive hover:text-destructive"
        onClick={() => setAskOpen(true)}
        disabled={pending}
      >
        <Trash2 className="size-4" />
        Excluir rotina
      </Button>
      <ConfirmDialog
        open={askOpen}
        onOpenChange={setAskOpen}
        title={`Excluir a rotina "${routineName}"?`}
        description="Os hábitos dela continuam existindo."
        confirmLabel="Excluir"
        destructive
        onConfirm={() => {
          setAskOpen(false);
          perform();
        }}
      />
    </>
  );
}
