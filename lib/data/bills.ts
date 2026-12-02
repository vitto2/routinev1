import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

type BillRow = Database["public"]["Tables"]["finance_bills"]["Row"];
type BillPaymentRow = Database["public"]["Tables"]["finance_bill_payments"]["Row"];

/** Contas ativas do usuário (a RLS já filtra por usuário). */
export async function getActiveBills(supabase: SupabaseClient<Database>): Promise<BillRow[]> {
  const { data, error } = await supabase
    .from("finance_bills")
    .select("*")
    .eq("active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Uma conta, inclusive encerrada (para a tela de edição). */
export async function getBill(supabase: SupabaseClient<Database>, id: string): Promise<BillRow | null> {
  const { data, error } = await supabase.from("finance_bills").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Pagamentos registrados do usuário. */
export async function getBillPayments(supabase: SupabaseClient<Database>): Promise<BillPaymentRow[]> {
  const { data, error } = await supabase
    .from("finance_bill_payments")
    .select("*")
    .order("period", { ascending: true })
    .limit(5000);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** false enquanto a migração 0007 não foi executada (a tabela ainda não existe). */
export async function billsReady(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { error } = await supabase.from("finance_bills").select("id").limit(1);
  if (!error) return true;
  if (error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message)) {
    return false;
  }
  throw new Error(error.message);
}
