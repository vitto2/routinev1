"use client";

import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { safeFilename } from "@/lib/export/csv";
import { inventoryCsv, type InventoryExportItem } from "@/lib/inventory/format";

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
    const file = new File([inventoryCsv(name, items, timezone)], safeFilename(`inventario ${name}`, "csv"), {
      type: "text/csv",
    });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return;
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      // cancelar a folha de compartilhamento não é erro
      if (cause instanceof DOMException && cause.name === "AbortError") return;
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
