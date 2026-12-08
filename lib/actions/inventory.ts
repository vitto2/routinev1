"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { inventoryNameSchema, removeItemSchema, scannedItemSchema, type ScannedItemInput } from "@/lib/validation/inventory";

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
 * Grava um código lido. Devolve "duplicate" quando o código já estava no inventário: a leitura
 * repetida não conta duas vezes. Inventário encerrado é recusado pelo banco (RLS).
 */
export async function addInventoryItem(input: ScannedItemInput): Promise<"added" | "duplicate"> {
  const { supabase, user } = await requireUser();
  const data = scannedItemSchema.parse(input);

  const { error } = await supabase.from("inventory_items").insert({
    user_id: user.id,
    inventory_id: data.inventoryId,
    code: data.code,
    format: data.format,
  });
  if (error) {
    if (error.code === "23505") return "duplicate";
    throw new Error(error.message);
  }

  revalidatePath(`/inventarios/${data.inventoryId}`);
  revalidatePath("/inventarios");
  return "added";
}

/** Encerra o inventário: a partir daqui ele só pode ser lido e exportado. */
export async function closeInventory(inventoryId: string): Promise<void> {
  const { supabase } = await requireUser();

  const { error } = await supabase
    .from("inventories")
    .update({ status: "closed", closed_at: new Date().toISOString() })
    .eq("id", inventoryId)
    .eq("status", "open");
  if (error) throw new Error(error.message);

  revalidatePath(`/inventarios/${inventoryId}`);
  revalidatePath("/inventarios");
}

/** Tira um código lido por engano. Só em inventário aberto: um inventário encerrado não muda. */
export async function removeInventoryItem(input: { inventoryId: string; code: string }): Promise<void> {
  const { supabase } = await requireUser();
  const data = removeItemSchema.parse(input);

  const { data: inventory, error: readError } = await supabase
    .from("inventories")
    .select("status")
    .eq("id", data.inventoryId)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!inventory) throw new Error("Inventário não encontrado");
  if (inventory.status !== "open") throw new Error("Inventário encerrado não pode ser alterado");

  const { error } = await supabase
    .from("inventory_items")
    .delete()
    .eq("inventory_id", data.inventoryId)
    .eq("code", data.code);
  if (error) throw new Error(error.message);

  revalidatePath(`/inventarios/${data.inventoryId}`);
  revalidatePath("/inventarios");
}
