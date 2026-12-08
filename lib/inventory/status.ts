import type { InventoryStatus } from "@/types/database.types";

export type { InventoryStatus };

export const STATUS_LABEL: Record<InventoryStatus, string> = {
  open: "Em andamento",
  paused: "Pausado",
  closed: "Encerrado",
};

/**
 * Mudanças de estado permitidas. Em andamento e pausado trocam entre si livremente; encerrado só
 * volta para pausado (reabrir para editar), nunca direto para leitura.
 */
const NEXT: Record<InventoryStatus, readonly InventoryStatus[]> = {
  open: ["paused", "closed"],
  paused: ["open", "closed"],
  closed: ["paused"],
};

export function canChangeStatus(from: InventoryStatus, to: InventoryStatus): boolean {
  return NEXT[from].includes(to);
}

/** Só com o inventário em andamento a câmera lê. */
export function canRead(status: InventoryStatus): boolean {
  return status === "open";
}

/** Códigos entram e saem em andamento ou pausado. Encerrado só se reabre. */
export function canEdit(status: InventoryStatus): boolean {
  return status !== "closed";
}
