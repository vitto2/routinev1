"use client";

import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { inventoryCsvFile } from "@/lib/inventory/export";
import { type InventoryExportItem } from "@/lib/inventory/format";
import { shareOrDownload } from "@/lib/share/file";

/**
 * Exporta todos os itens do inventário em CSV e abre a folha de compartilhamento do aparelho
 * (WhatsApp, e-mail, Arquivos...). Onde não há compartilhamento de arquivo, baixa o arquivo.
 */
export function ExportInventoryButton({
  name,
  items,
  timezone,
}: {
  name: string;
  items: InventoryExportItem[];
  timezone: string;
}) {
  const exportNow = async () => {
    try {
      await shareOrDownload(inventoryCsvFile(name, items, timezone), name);
    } catch {
      toast.error("Não foi possível exportar. Tente de novo.");
    }
  };

  return (
    <Button variant="outline" size="lg" disabled={items.length === 0} onClick={exportNow}>
      <Download aria-hidden />
      Exportar e compartilhar
    </Button>
  );
}
