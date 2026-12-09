"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { renameInventory } from "@/lib/actions/inventory";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";

/** Lápis ao lado do título: abre a troca de nome do inventário. */
export function RenameInventoryButton({ inventoryId, name }: { inventoryId: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton icon={Pencil} label="Renomear inventário" onClick={() => setOpen(true)} />
      <RenameInventoryDialog open={open} onOpenChange={setOpen} inventoryId={inventoryId} currentName={name} />
    </>
  );
}

export function RenameInventoryDialog({
  open,
  onOpenChange,
  inventoryId,
  currentName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inventoryId: string;
  currentName: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-bold tracking-tight">Nome do inventário</DialogTitle>
          <DialogDescription>Pode mudar quando quiser. A data de criação continua a mesma.</DialogDescription>
        </DialogHeader>
        <RenameForm inventoryId={inventoryId} currentName={currentName} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Montado só com o diálogo aberto, então cada abertura começa com o nome atual. */
function RenameForm({ inventoryId, currentName, onDone }: { inventoryId: string; currentName: string; onDone: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(currentName);
  const [busy, startBusy] = useTransition();
  const trimmed = name.trim();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmed || busy) return;
    startBusy(async () => {
      try {
        const result = await renameInventory({ inventoryId, name: trimmed });
        if ("rejected" in result) {
          toast.error(result.rejected);
          return;
        }
        toast.success("Nome atualizado.");
        onDone();
        router.refresh();
      } catch {
        toast.error("Sem conexão com o servidor. Tente de novo quando a conexão voltar.");
      }
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field id="inventory-name" label="Nome" required>
        {(props) => (
          <Input {...props} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} autoFocus />
        )}
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy || !trimmed}>
          Salvar
        </Button>
      </div>
    </form>
  );
}
