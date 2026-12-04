import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findDuplicateCandidate, type EntryLite } from "@/lib/bank/reconcile";
import { addDaysISO } from "@/lib/dates";
import type { Database } from "@/types/database.types";

type Supabase = SupabaseClient<Database>;
export type BankConnection = Database["public"]["Tables"]["bank_connections"]["Row"];
export type BankTransaction = Database["public"]["Tables"]["bank_transactions"]["Row"];
export type BankRule = Database["public"]["Tables"]["bank_rules"]["Row"];

/** Transação para revisar, com o lançamento que pode ser a mesma compra (se houver um ainda não ligado). */
export type ReviewItem = { tx: BankTransaction; candidate: EntryLite | null };

/** false enquanto a migração 0008 não foi executada (a tabela ainda não existe). */
export async function bankReady(supabase: Supabase): Promise<boolean> {
  const { error } = await supabase.from("bank_connections").select("id").limit(1);
  if (!error) return true;
  if (error.code === "42P01" || error.code === "PGRST205" || /could not find the table|does not exist/i.test(error.message)) {
    return false;
  }
  throw new Error(error.message);
}

export async function getBankConnections(supabase: Supabase): Promise<BankConnection[]> {
  const { data, error } = await supabase.from("bank_connections").select("*").order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getBankRules(supabase: Supabase): Promise<BankRule[]> {
  const { data, error } = await supabase.from("bank_rules").select("*").order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function countBankReview(supabase: Supabase): Promise<number> {
  const { count, error } = await supabase
    .from("bank_transactions")
    .select("id", { count: "exact", head: true })
    .eq("status", "new");
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Pendentes de revisão e ignoradas. Cada pendente vem com o lançamento que pode ser a mesma compra. */
export async function getBankReview(supabase: Supabase): Promise<{ items: ReviewItem[]; ignored: BankTransaction[] }> {
  const [pendingResult, ignoredResult, linkedResult] = await Promise.all([
    supabase.from("bank_transactions").select("*").eq("status", "new").order("occurred_on", { ascending: false }).limit(500),
    supabase.from("bank_transactions").select("*").eq("status", "ignored").order("occurred_on", { ascending: false }).limit(200),
    supabase.from("bank_transactions").select("entry_id").not("entry_id", "is", null),
  ]);
  for (const result of [pendingResult, ignoredResult, linkedResult]) {
    if (result.error) throw new Error(result.error.message);
  }

  const pending = pendingResult.data ?? [];
  const ignored = ignoredResult.data ?? [];
  if (pending.length === 0) return { items: [], ignored };

  // lançamento já ligado a uma transação do banco não pode ser sugerido de novo
  const linked = new Set((linkedResult.data ?? []).map((row) => row.entry_id));
  const dates = pending.map((tx) => tx.occurred_on);
  const from = dates.reduce((a, b) => (a < b ? a : b));
  const to = dates.reduce((a, b) => (a > b ? a : b));
  const { data: entries, error } = await supabase
    .from("finance_entries")
    .select("id, kind, amount_cents, occurred_on, description")
    .gte("occurred_on", addDaysISO(from, -3))
    .lte("occurred_on", addDaysISO(to, 3))
    .limit(5000);
  if (error) throw new Error(error.message);
  const candidates: EntryLite[] = (entries ?? []).filter((entry) => !linked.has(entry.id));

  return {
    items: pending.map((tx) => ({ tx, candidate: findDuplicateCandidate(tx, candidates) })),
    ignored,
  };
}
