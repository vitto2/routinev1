import { safeFilename } from "@/lib/export/csv";
import { inventoryCsv, type InventoryExportItem } from "@/lib/inventory/format";

/** O CSV de um inventário como arquivo, pronto para a folha de compartilhamento ou para o download. */
export function inventoryCsvFile(name: string, items: InventoryExportItem[], timeZone?: string): File {
  return new File([inventoryCsv(name, items, timeZone)], safeFilename(`inventario ${name}`, "csv"), {
    type: "text/csv",
  });
}
