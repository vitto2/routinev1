import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

type FinanceRow = Database["public"]["Tables"]["finance_entries"]["Row"];

/** Todos os lançamentos do usuário (a RLS já filtra). Pagina para passar de 1000 linhas. */
export async function getFinanceEntries(supabase: SupabaseClient<Database>): Promise<FinanceRow[]> {
  const PAGE = 1000;
  const rows: FinanceRow[] = [];

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("finance_entries")
      .select("*")
      .order("occurred_on", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);

    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) break;
  }

  return rows;
}

export async function getFinanceEntry(supabase: SupabaseClient<Database>, id: string): Promise<FinanceRow | null> {
  const { data, error } = await supabase.from("finance_entries").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** false enquanto a migração 0006 não foi executada (a tabela ainda não existe). */
export async function financeReady(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { error } = await supabase.from("finance_entries").select("id").limit(1);
  if (!error) return true;
  if (error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message)) {
    return false;
  }
  throw new Error(error.message);
}
