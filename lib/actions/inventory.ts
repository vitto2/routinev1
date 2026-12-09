"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { STATUS_LABEL, canChangeStatus, type InventoryStatus } from "@/lib/inventory/status";
import {
  deleteInventorySchema,
  inventoryItemSchema,
  inventoryNameSchema,
  renameInventorySchema,
  statusChangeSchema,
  type InventoryItemInput,
} from "@/lib/validation/inventory";

/**
 * Resultado de uma ação. `rejected` é recusa de propósito (inventário encerrado, dado inválido):
 * a fila offline descarta o item sem reenviar. Falha de rede ou do banco vem como exceção, e a fila
 * tenta de novo depois.
 */
export type ActionResult = { ok: true } | { rejected: string };

/** Cria um inventário em andamento e devolve o id para abrir a tela de leitura. */
export async function createInventory(name: string): Promise<string> {
  const { supabase, user } = await requireUser();
  const cleanName = inventoryNameSchema.parse(name);

  const { data, error } = await supabase
    .from("inventories")
    .insert({ user_id: user.id, name: cleanName })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  revalidatePath("/inventarios");
  return data.id;
}

/**
 * Grava (present) ou tira (!present) um código do inventário. Chamada pela fila offline, então é
 * idempotente: reenviar depois de uma queda não duplica nem apaga nada além do pretendido.
 * Só inventário em andamento ou pausado aceita alteração. A lista da tela não depende desta resposta,
 * por isso a ação não revalida a página (menos trabalho a cada leitura).
 */
export async function setInventoryItem(input: InventoryItemInput): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const parsed = inventoryItemSchema.safeParse(input);
  if (!parsed.success) return { rejected: "Código inválido." };
  const data = parsed.data;

  const { data: inventory, error: readError } = await supabase
    .from("inventories")
    .select("status")
    .eq("id", data.inventoryId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!inventory) return { rejected: "Inventário não encontrado." };
  if (inventory.status === "closed") return { rejected: "Inventário encerrado. Reabra para editar." };

  if (data.present) {
    // o mesmo código não entra duas vezes: se já existe, a gravação repetida não faz nada
    const { error } = await supabase.from("inventory_items").upsert(
      {
        user_id: user.id,
        inventory_id: data.inventoryId,
        code: data.code,
        format: data.format,
        scanned_at: data.scannedAt,
      },
      { onConflict: "inventory_id,code", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("inventory_items")
      .delete()
      .eq("inventory_id", data.inventoryId)
      .eq("code", data.code);
    if (error) throw new Error(error.message);
  }

  return { ok: true };
}

/**
 * Pausa, retoma, encerra ou reabre o inventário, sempre por uma transição permitida
 * (lib/inventory/status.ts). A troca só vale se o estado ainda for o que a tela viu.
 */
export async function changeInventoryStatus(input: { inventoryId: string; to: InventoryStatus }): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const data = statusChangeSchema.parse(input);

  const { data: current, error: readError } = await supabase
    .from("inventories")
    .select("status")
    .eq("id", data.inventoryId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!current) return { rejected: "Inventário não encontrado." };

  if (!canChangeStatus(current.status, data.to)) {
    return {
      rejected: `Não dá para passar de ${STATUS_LABEL[current.status].toLowerCase()} para ${STATUS_LABEL[data.to].toLowerCase()}.`,
    };
  }

  const { data: updated, error } = await supabase
    .from("inventories")
    .update({ status: data.to, closed_at: data.to === "closed" ? new Date().toISOString() : null })
    .eq("id", data.inventoryId)
    .eq("status", current.status)
    .select("id");
  if (error) return { rejected: "Não foi possível mudar o estado do inventário. Tente de novo." };
  if (!updated || updated.length === 0) {
    return { rejected: "O inventário mudou em outro lugar. Atualize a tela." };
  }

  revalidatePath(`/inventarios/${data.inventoryId}`);
  revalidatePath("/inventarios");
  return { ok: true };
}

/** Troca o nome do inventário. Vale em qualquer estado: o nome não mexe nos códigos nem na data de criação. */
export async function renameInventory(input: { inventoryId: string; name: string }): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = renameInventorySchema.safeParse(input);
  if (!parsed.success) return { rejected: parsed.error.issues[0]?.message ?? "Nome inválido." };

  const { data, error } = await supabase
    .from("inventories")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.inventoryId)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return { rejected: "Inventário não encontrado." };

  revalidatePath(`/inventarios/${parsed.data.inventoryId}`);
  revalidatePath("/inventarios");
  return { ok: true };
}

/**
 * Apaga o inventário e todos os seus códigos, de vez (os códigos saem em cascata). A tela só pede isso
 * depois que a pessoa exportou, e `expectedCount` é a quantidade que ela exportou. Se o banco tiver
 * outra quantidade (ex.: leitura feita em outro aparelho), nada é apagado: é preciso exportar de novo.
 */
export async function deleteInventory(input: { inventoryId: string; expectedCount: number }): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const parsed = deleteInventorySchema.safeParse(input);
  if (!parsed.success) return { rejected: "Inventário inválido." };
  const { inventoryId, expectedCount } = parsed.data;

  const { count, error: countError } = await supabase
    .from("inventory_items")
    .select("id", { count: "exact", head: true })
    .eq("inventory_id", inventoryId);
  if (countError) throw new Error(countError.message);
  if ((count ?? 0) !== expectedCount) {
    return { rejected: "O inventário mudou desde a exportação. Atualize a tela, exporte de novo e apague." };
  }

  const { data, error } = await supabase.from("inventories").delete().eq("id", inventoryId).select("id");
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return { rejected: "Inventário não encontrado." };

  revalidatePath("/inventarios");
  return { ok: true };
}
