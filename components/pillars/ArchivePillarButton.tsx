"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive } from "lucide-react";
import { archivePillar } from "@/lib/actions/pillars";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function ArchivePillarButton({ pillarId }: { pillarId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [askOpen, setAskOpen] = useState(false);

  function perform() {
    startTransition(async () => {
      try {
        await archivePillar(pillarId);
        toast.success("Pilar arquivado");
        router.push("/pillars");
        router.refresh();
      } catch {
        toast.error("Não foi possível arquivar o pilar");
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="text-muted-foreground"
        onClick={() => setAskOpen(true)}
        disabled={pending}
      >
        <Archive className="size-4" />
        Arquivar pilar
      </Button>
      <ConfirmDialog
        open={askOpen}
        onOpenChange={setAskOpen}
        title="Arquivar este pilar?"
        description="Os hábitos vinculados continuam existindo, mas sem pilar."
        confirmLabel="Arquivar"
        onConfirm={() => {
          setAskOpen(false);
          perform();
        }}
      />
    </>
  );
}
