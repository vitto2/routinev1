"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArchiveRestore } from "lucide-react";
import { archiveHabit, unarchiveHabit } from "@/lib/actions/habits";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ArchiveHabitButton({
  habitId,
  active,
}: {
  habitId: string;
  active: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [askOpen, setAskOpen] = useState(false);

  // Arquivar pede confirmação (o hábito sai da lista); reativar não.
  function handleClick() {
    if (active) {
      setAskOpen(true);
      return;
    }
    perform();
  }

  function perform() {
    startTransition(async () => {
      try {
        if (active) {
          await archiveHabit(habitId);
          toast.success("Hábito arquivado");
        } else {
          await unarchiveHabit(habitId);
          toast.success("Hábito reativado");
        }
        router.push("/habits");
        router.refresh();
      } catch {
        toast.error("Não foi possível atualizar o hábito");
      }
    });
  }

  return (
    <>
      <Button type="button" variant="outline" className="w-full" onClick={handleClick} disabled={pending}>
        {active ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
        {active ? "Arquivar hábito" : "Reativar hábito"}
      </Button>
      <ConfirmDialog
        open={askOpen}
        onOpenChange={setAskOpen}
        title="Arquivar este hábito?"
        description="O histórico é preservado."
        confirmLabel="Arquivar"
        onConfirm={() => {
          setAskOpen(false);
          perform();
        }}
      />
    </>
  );
}
