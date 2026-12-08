import type { PendingEntry } from "@/lib/offline/queue";

/** Um código na lista da tela. `id` é o do banco, ou provisório enquanto ainda não foi salvo. */
export type InventoryItemView = { id: string; code: string; format: string; scanned_at: string };

/**
 * Aplica à lista as alterações ainda não confirmadas pelo servidor (na ordem em que foram feitas).
 * Lida com a fila offline: um código lido sem internet e não enviado ainda entra na lista depois
 * de recarregar a página, e uma remoção pendente continua tirando o código da tela.
 */
export function applyPendingItems(items: InventoryItemView[], entries: PendingEntry[]): InventoryItemView[] {
  const byCode = new Map(items.map((item) => [item.code, item]));

  const ordered = entries
    .filter((entry): entry is Extract<PendingEntry, { kind: "inventory-item" }> => entry.kind === "inventory-item")
    .sort((a, b) => a.updatedAt - b.updatedAt);

  for (const entry of ordered) {
    if (entry.present) {
      if (!byCode.has(entry.code)) {
        byCode.set(entry.code, { id: `local-${entry.code}`, code: entry.code, format: entry.format, scanned_at: entry.scannedAt });
      }
    } else {
      byCode.delete(entry.code);
    }
  }

  return [...byCode.values()].sort((a, b) => Date.parse(b.scanned_at) - Date.parse(a.scanned_at));
}
