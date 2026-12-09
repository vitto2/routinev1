"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteInventory } from "@/lib/actions/inventory";
import { inventoryCsvFile } from "@/lib/inventory/export";
import { type InventoryExportItem } from "@/lib/inventory/format";
import { shareOrDownload } from "@/lib/share/file";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

function countLabel(n: number): string {
  return n === 1 ? "1 equipamento" : `${n} equipamentos`;
}

/**
 * Apaga o inventário e os códigos dele, de vez.
 * - Sem códigos: só pede a confirmação.
 * - Com códigos: primeiro entrega o CSV (folha de compartilhamento ou download). O inventário só é
 *   apagado depois disso; se a folha for fechada sem escolher nada, nada acontece.
 * O servidor confere a quantidade exportada antes de apagar.
 */
export function DeleteInventoryDialog({
  open,
  onOpenChange,
  inventoryId,
  name,
  items,
  timezone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inventoryId: string;
  name: string;
  items: InventoryExportItem[];
  timezone: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const count = items.length;

  /** apaga no servidor; `exported` é a quantidade que a pessoa recebeu no arquivo */
  const remove = async (exported: number) => {
    setBusy(true);
    try {
      const result = await deleteInventory({ inventoryId, expectedCount: exported });
      if ("rejected" in result) {
        setBusy(false);
        toast.error(result.rejected);
        onOpenChange(false);
        router.refresh();
        return;
      }
      toast.success("Inventário apagado.");
      router.replace("/inventarios");
    } catch {
      setBusy(false);
      toast.error("Sem conexão com o servidor. Nada foi apagado; tente de novo.");
    }
  };

  /**
   * O toque abre a folha na hora. O arquivo e a contagem vêm da mesma foto da lista: código lido
   * enquanto a folha está aberta não entra no arquivo nem na contagem, e o servidor recusa apagar.
   */
  const shareThenRemove = () => {
    const exported = items;
    setBusy(true);
    shareOrDownload(inventoryCsvFile(name, exported, timezone), name)
      .then((outcome) => {
        if (outcome === "cancelled") {
          setBusy(false);
          return;
        }
        return remove(exported.length);
      })
      .catch(() => {
        setBusy(false);
        toast.error("Não foi possível compartilhar. Nada foi apagado.");
      });
  };

  if (count === 0) {
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Apagar inventário?"
        description={`"${name}" será apagado de vez. Não dá para desfazer.`}
        confirmLabel="Apagar"
        destructive
        pending={busy}
        onConfirm={() => void remove(0)}
      />
    );
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Salve os dados antes de apagar"
      description={`"${name}" tem ${countLabel(count)} lidos. Vai abrir o compartilhamento do arquivo com todos eles (ou o download, num computador). O inventário só é apagado depois disso.`}
      confirmLabel="Compartilhar e apagar"
      destructive
      pending={busy}
      onConfirm={shareThenRemove}
    />
  );
}
