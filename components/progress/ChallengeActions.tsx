"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CircleStop, RotateCcw } from "lucide-react";
import { endChallenge, renewChallenge } from "@/lib/actions/challenges";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ChallengeActions({
  habitId,
  finished,
}: {
  habitId: string;
  finished: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [askEnd, setAskEnd] = useState(false);

  function perform(action: "renew" | "end") {
    startTransition(async () => {
      try {
        if (action === "renew") {
          await renewChallenge(habitId);
          toast.success("Novo desafio começou hoje");
        } else {
          await endChallenge(habitId);
          toast.success("Desafio encerrado");
        }
        router.refresh();
      } catch {
        toast.error("Não foi possível atualizar o desafio");
      }
    });
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {finished ? (
          <Button type="button" onClick={() => perform("renew")} disabled={pending}>
            <RotateCcw aria-hidden />
            Recomeçar desafio
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={() => setAskEnd(true)} disabled={pending}>
          <CircleStop aria-hidden />
          Encerrar desafio
        </Button>
      </div>
      <ConfirmDialog
        open={askEnd}
        onOpenChange={setAskEnd}
        title="Encerrar o desafio?"
        description="O hábito e seu histórico continuam."
        confirmLabel="Encerrar"
        onConfirm={() => {
          setAskEnd(false);
          perform("end");
        }}
      />
    </>
  );
}
