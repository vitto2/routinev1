"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { deleteRoutine } from "@/lib/actions/routines";
import { Button } from "@/components/ui/button";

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

  function handleDelete() {
    if (!confirm(`Excluir a rotina "${routineName}"? Os hábitos dela continuam existindo.`)) return;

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
    <Button
      type="button"
      variant="ghost"
      className="text-destructive hover:text-destructive"
      onClick={handleDelete}
      disabled={pending}
    >
      <Trash2 className="size-4" />
      Excluir rotina
    </Button>
  );
}
