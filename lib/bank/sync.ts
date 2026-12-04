import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calendarDate } from "@/lib/bank/normalize";
import { importWindow, planImport, type PlannedTransaction } from "@/lib/bank/plan";
import { createPluggyClient, describePluggyError, PluggyError, type PluggyCredentials } from "@/lib/bank/pluggy";
import { blockingItemProblem } from "@/lib/bank/status";
import { todayISO } from "@/lib/dates";
import { pluralize } from "@/lib/format";
import type { Database } from "@/types/database.types";

type Supabase = SupabaseClient<Database>;
type Connection = Pick<Database["public"]["Tables"]["bank_connections"]["Row"], "id" | "item_id" | "last_synced_at">;
type ConnectionPatch = Database["public"]["Tables"]["bank_connections"]["Update"];

export type SyncOutcome = { ok: true; newCount: number; message: string } | { ok: false; message: string };

/** Só contas que o Pluggy classifica como conta corrente (BANK) ou cartão de crédito (CREDIT). */
const ACCOUNT_TYPES = new Set(["BANK", "CREDIT"]);
const BATCH_SIZE = 200;

export function newCountMessage(count: number): string {
  if (count === 0) return "Nada novo desde a última sincronização.";
  return `${pluralize(count, "transação nova", "transações novas")} para revisar.`;
}

/**
 * Busca as transações liquidadas das contas da conexão e grava as novas para revisão.
 * Não cria lançamento: isso é decisão do usuário, na tela de revisão.
 * Transação que já existe não é alterada (o identificador do Pluggy é único por usuário),
 * então uma revisão feita antes não é desfeita por uma sincronização depois.
 */
export async function syncBankConnection(input: {
  supabase: Supabase;
  userId: string;
  connection: Connection;
  credentials: PluggyCredentials;
  timeZone: string;
  nowMs?: number;
}): Promise<SyncOutcome> {
  const { supabase, userId, connection, credentials, timeZone } = input;
  const nowMs = input.nowMs ?? Date.now();
  const client = createPluggyClient({ credentials });

  try {
    const item = await client.getItem(connection.item_id);
    const blocked = blockingItemProblem(item.status);
    if (blocked) {
      await saveConnection(supabase, connection.id, { item_status: item.status, last_error: blocked });
      return { ok: false, message: blocked };
    }

    const accounts = (await client.listAccounts(connection.item_id)).filter((account) => ACCOUNT_TYPES.has(account.type));
    const rules = await loadRules(supabase);
    const lastSyncedDate = connection.last_synced_at ? calendarDate(connection.last_synced_at, timeZone) : null;
    const window = importWindow(lastSyncedDate, todayISO(timeZone));

    const planned: PlannedTransaction[] = [];
    for (const account of accounts) {
      const transactions = await client.listTransactions(account.id, window);
      planned.push(...planImport(transactions, { accountType: account.type, timeZone, rules }));
    }

    const newCount = await insertNew(supabase, userId, connection.id, planned);
    await saveConnection(supabase, connection.id, {
      item_status: item.status,
      consent_expires_at: item.consentExpiresAt ?? null,
      last_error: null,
      last_synced_at: new Date(nowMs).toISOString(),
    });
    return { ok: true, newCount, message: newCountMessage(newCount) };
  } catch (error) {
    if (!(error instanceof PluggyError)) console.error("[banco] sincronização:", error);
    const message = describePluggyError(error);
    await saveConnection(supabase, connection.id, { last_error: message });
    return { ok: false, message };
  }
}

async function loadRules(supabase: Supabase): Promise<string[]> {
  const { data, error } = await supabase.from("bank_rules").select("match_text");
  if (error) throw new Error(error.message);
  return (data ?? []).map((rule) => rule.match_text);
}

/** Grava só o que é novo. Conflito com o que já existe é ignorado, e a decisão do usuário fica como está. */
async function insertNew(supabase: Supabase, userId: string, connectionId: string, planned: PlannedTransaction[]): Promise<number> {
  let inserted = 0;
  for (let start = 0; start < planned.length; start += BATCH_SIZE) {
    const rows = planned
      .slice(start, start + BATCH_SIZE)
      .map((row) => ({ ...row, user_id: userId, connection_id: connectionId }));
    const { data, error } = await supabase
      .from("bank_transactions")
      .upsert(rows, { onConflict: "user_id,external_id", ignoreDuplicates: true })
      .select("id");
    if (error) throw new Error(error.message);
    inserted += data?.length ?? 0;
  }
  return inserted;
}

async function saveConnection(supabase: Supabase, connectionId: string, patch: ConnectionPatch): Promise<void> {
  const { error } = await supabase.from("bank_connections").update(patch).eq("id", connectionId);
  if (error) console.error("[banco] não salvou a conexão:", error.message);
}
