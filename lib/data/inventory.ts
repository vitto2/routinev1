import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

type InventoryRow = Database["public"]["Tables"]["inventories"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];

export type InventorySummary = InventoryRow & { itemCount: number };

/** Inventários do usuário, do mais recente ao mais antigo, com a quantidade de itens lidos. */
export async function getInventories(supabase: SupabaseClient<Database>): Promise<InventorySummary[]> {
  const { data, error } = await supabase
    .from("inventories")
    .select("*, inventory_items(count)")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const { inventory_items, ...inventory } = row as InventoryRow & {
      inventory_items: { count: number }[];
    };
    return { ...inventory, itemCount: inventory_items?.[0]?.count ?? 0 };
  });
}

export async function getInventory(supabase: SupabaseClient<Database>, id: string): Promise<InventoryRow | null> {
  const { data, error } = await supabase.from("inventories").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Itens lidos do inventário, do último ao primeiro. */
export async function getInventoryItems(
  supabase: SupabaseClient<Database>,
  inventoryId: string,
): Promise<InventoryItemRow[]> {
  const { data, error } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("inventory_id", inventoryId)
    .order("scanned_at", { ascending: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** false enquanto a migração 0010 não foi executada (a tabela ainda não existe). */
export async function inventoriesReady(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { error } = await supabase.from("inventories").select("id").limit(1);
  if (!error) return true;
  if (error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message)) {
    return false;
  }
  throw new Error(error.message);
}
