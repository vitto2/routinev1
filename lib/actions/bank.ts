"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { ZodError, z } from "zod";
import { requireUser } from "@/lib/auth";
import { readPluggyCredentials } from "@/lib/bank/config";
import { normalizeText } from "@/lib/bank/normalize";
import { createPluggyClient, describePluggyError, itemBelongsTo, type PluggyCredentials } from "@/lib/bank/pluggy";
import { matchesAnyRule } from "@/lib/bank/reconcile";
import { blockingItemProblem } from "@/lib/bank/status";
import { syncBankConnection } from "@/lib/bank/sync";
import { getOrCreateProfile } from "@/lib/data/profile";
import { EXPENSE_CATEGORY_KEYS, INCOME_CATEGORY_KEYS } from "@/lib/finance/catalog";
import { bankItemSchema, confirmBankSchema } from "@/lib/validation/bank";
import type { Database } from "@/types/database.types";

/**
 * Resultado das ações do banco. Erros esperados vêm com mensagem em português; o resto vira uma mensagem genérica.
 * Não usa `throw` na borda: em produção o Next troca a mensagem de um erro lançado por uma genérica.
 */
export type BankResult<T extends object = object> = ({ ok: true } & T) | { ok: false; message: string };

type Supabase = SupabaseClient<Database>;
type BankTransaction = Database["public"]["Tables"]["bank_transactions"]["Row"];

const CONFIG_MESSAGE = "Falta configurar o Pluggy: defina PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET e reimplante o app.";
const STALE_MESSAGE = "Esta transação já foi tratada. Atualize a página.";

class UserError extends Error {}

function userError(message: string): never {
  throw new UserError(message);
}

async function run<T extends object>(task: () => Promise<T>): Promise<BankResult<T>> {
  try {
    return { ok: true, ...(await task()) };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, message: error.message };
    if (error instanceof ZodError) return { ok: false, message: error.issues[0]?.message ?? "Dados inválidos." };
    console.error("[banco]", error);
    return { ok: false, message: "Não foi possível concluir agora. Tente de novo." };
  }
}

function credentialsOrFail(): PluggyCredentials {
  const credentials = readPluggyCredentials();
  if (!credentials) userError(CONFIG_MESSAGE);
  return credentials;
}

async function fetchItem(credentials: PluggyCredentials, itemId: string) {
  try {
    return await createPluggyClient({ credentials }).getItem(itemId);
  } catch (error) {
    return userError(describePluggyError(error));
  }
}

async function connectTokenFor(credentials: PluggyCredentials, userId: string): Promise<string> {
  try {
    return await createPluggyClient({ credentials }).createConnectToken({ clientUserId: userId });
  } catch (error) {
    return userError(describePluggyError(error));
  }
}

/** O app guarda uma conexão só. Para trocar, desconecte a atual antes. */
async function assertNoConnection(supabase: Supabase): Promise<void> {
  const { data: existing, error } = await supabase.from("bank_connections").select("id").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (existing) userError("Já existe uma conexão. Desconecte a atual antes de conectar outra.");
}

async function loadConnection(supabase: Supabase, id: string) {
  const { data, error } = await supabase
    .from("bank_connections")
    .select("id, item_id, last_synced_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) userError("Conexão não encontrada.");
  return data;
}

async function loadNewTransaction(supabase: Supabase, id: string): Promise<BankTransaction> {
  const { data, error } = await supabase
    .from("bank_transactions")
    .select("*")
    .eq("id", id)
    .eq("status", "new")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) userError(STALE_MESSAGE);
  return data;
}

function importNote(installment: string | null): string {
  return installment ? `Importado do banco · ${installment}` : "Importado do banco";
}

/** Conecta a conta: confere o ID no Pluggy, grava a conexão e já faz a primeira sincronização. */
export async function connectBank(input: unknown): Promise<BankResult<{ message: string }>> {
  return run(async () => {
    const { itemId } = bankItemSchema.parse(input);
    const credentials = credentialsOrFail();
    const { supabase, user } = await requireUser();
    const profile = await getOrCreateProfile(supabase, user.id);
    await assertNoConnection(supabase);

    const item = await fetchItem(credentials, itemId);
    if (!itemBelongsTo(item, user.id)) userError("Esta conexão pertence a outra conta do app.");
    const { data: connection, error } = await supabase
      .from("bank_connections")
      .insert({
        user_id: user.id,
        item_id: itemId,
        item_status: item.status,
        consent_expires_at: item.consentExpiresAt ?? null,
        last_error: blockingItemProblem(item.status),
      })
      .select("id, item_id, last_synced_at")
      .single();
    if (error) {
      if (error.code === "23505") userError("Essa conexão já está cadastrada.");
      throw new Error(error.message);
    }

    const outcome = await syncBankConnection({
      supabase,
      userId: user.id,
      connection,
      credentials,
      timeZone: profile.timezone,
    });
    revalidatePath("/", "layout");
    return {
      message: outcome.ok ? `Conta conectada. ${outcome.message}` : `Conta conectada, mas a leitura falhou. ${outcome.message}`,
    };
  });
}

/**
 * Cria o token que abre o widget do Pluggy. Não recebe nada do cliente: o ID do usuário vem da sessão.
 * O ID da conexão volta pelo widget e segue pelo `connectBank`, que confere o item no Pluggy antes de gravar.
 */
export async function startBankConnection(): Promise<BankResult<{ connectToken: string }>> {
  return run(async () => {
    const credentials = credentialsOrFail();
    const { supabase, user } = await requireUser();
    await assertNoConnection(supabase);
    const connectToken = await connectTokenFor(credentials, user.id);
    return { connectToken };
  });
}

/** Busca as transações novas agora. Em falha, a mensagem fica salva na conexão e aparece na tela. */
export async function syncBank(connectionId: string): Promise<BankResult<{ newCount: number; message: string }>> {
  return run(async () => {
    const id = z.uuid().parse(connectionId);
    const credentials = credentialsOrFail();
    const { supabase, user } = await requireUser();
    const profile = await getOrCreateProfile(supabase, user.id);
    const connection = await loadConnection(supabase, id);

    const outcome = await syncBankConnection({
      supabase,
      userId: user.id,
      connection,
      credentials,
      timeZone: profile.timezone,
    });
    revalidatePath("/", "layout");
    if (!outcome.ok) userError(outcome.message);
    return { newCount: outcome.newCount, message: outcome.message };
  });
}

/** Desconecta. O banco apaga as pendentes e as ignoradas (trigger da 0009); as já lançadas ou vinculadas ficam guardadas, sem conexão. */
export async function disconnectBank(connectionId: string): Promise<BankResult> {
  return run(async () => {
    const id = z.uuid().parse(connectionId);
    const { supabase } = await requireUser();
    const { error } = await supabase.from("bank_connections").delete().eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return {};
  });
}

/** Cria o lançamento no Financeiro com a categoria e a forma escolhidas. Se a transação mudou antes, desfaz a criação. */
export async function launchBankTransaction(
  id: string,
  input: unknown,
): Promise<BankResult<{ entryId: string }>> {
  return run(async () => {
    const txId = z.uuid().parse(id);
    const data = confirmBankSchema.parse(input);
    const { supabase, user } = await requireUser();
    const tx = await loadNewTransaction(supabase, txId);

    const allowed: readonly string[] = tx.kind === "income" ? INCOME_CATEGORY_KEYS : EXPENSE_CATEGORY_KEYS;
    if (!allowed.includes(data.category)) userError("Esta categoria não combina com uma entrada ou uma saída.");

    const { data: entry, error: entryError } = await supabase
      .from("finance_entries")
      .insert({
        user_id: user.id,
        kind: tx.kind,
        description: tx.description.slice(0, 120),
        amount_cents: tx.amount_cents,
        category: data.category,
        payment_method: data.payment_method,
        occurred_on: tx.occurred_on,
        recurring: false,
        installments_total: null,
        installment_current: null,
        note: importNote(tx.installment_label),
      })
      .select("id")
      .single();
    if (entryError) throw new Error(entryError.message);

    const { data: updated, error } = await supabase
      .from("bank_transactions")
      .update({
        status: "imported",
        entry_id: entry.id,
        category: data.category,
        payment_method: data.payment_method,
      })
      .eq("id", txId)
      .eq("status", "new")
      .select("id");
    if (error || !updated?.length) {
      await supabase.from("finance_entries").delete().eq("id", entry.id);
      if (error) throw new Error(error.message);
      userError(STALE_MESSAGE);
    }

    revalidatePath("/", "layout");
    return { entryId: entry.id };
  });
}

/** Desfaz um lançamento criado pela revisão. A transação volta para a lista de revisão (regra do banco). */
export async function undoBankLaunch(entryId: string): Promise<BankResult> {
  return run(async () => {
    const id = z.uuid().parse(entryId);
    const { supabase } = await requireUser();
    const { error } = await supabase.from("finance_entries").delete().eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return {};
  });
}

/** Liga a transação a um lançamento que já existia (por exemplo, uma compra que você lançou à mão). */
export async function linkBankTransaction(id: string, entryId: string): Promise<BankResult> {
  return run(async () => {
    const txId = z.uuid().parse(id);
    const targetId = z.uuid().parse(entryId);
    const { supabase } = await requireUser();
    const tx = await loadNewTransaction(supabase, txId);

    const { data: entry, error: entryError } = await supabase
      .from("finance_entries")
      .select("id, kind, amount_cents")
      .eq("id", targetId)
      .maybeSingle();
    if (entryError) throw new Error(entryError.message);
    if (!entry || entry.kind !== tx.kind || entry.amount_cents !== tx.amount_cents) {
      userError("Esse lançamento não tem o mesmo tipo e valor desta transação.");
    }

    const { data: updated, error } = await supabase
      .from("bank_transactions")
      .update({ status: "linked", entry_id: entry.id })
      .eq("id", txId)
      .eq("status", "new")
      .select("id");
    if (error) {
      if (error.code === "23505") userError("Esse lançamento já está ligado a outra transação.");
      throw new Error(error.message);
    }
    if (!updated?.length) userError(STALE_MESSAGE);

    revalidatePath("/", "layout");
    return {};
  });
}

/**
 * Ignora a transação. Com `always`, cria uma regra pela descrição: as próximas com o mesmo texto
 * (e as pendentes que já batem) também ficam ignoradas.
 */
export async function ignoreBankTransaction(id: string, always: boolean): Promise<BankResult> {
  return run(async () => {
    const txId = z.uuid().parse(id);
    const { supabase, user } = await requireUser();
    const tx = await loadNewTransaction(supabase, txId);

    const { error } = await supabase
      .from("bank_transactions")
      .update({ status: "ignored", ignored_reason: "manual" })
      .eq("id", txId)
      .eq("status", "new");
    if (error) throw new Error(error.message);

    if (always) {
      const rule = normalizeText(tx.description).slice(0, 120);
      if (rule.length >= 2) {
        const { error: ruleError } = await supabase
          .from("bank_rules")
          .upsert({ user_id: user.id, match_text: rule }, { onConflict: "user_id,match_text", ignoreDuplicates: true });
        if (ruleError) throw new Error(ruleError.message);

        const { data: pending, error: pendingError } = await supabase
          .from("bank_transactions")
          .select("id, description")
          .eq("status", "new");
        if (pendingError) throw new Error(pendingError.message);
        const ids = (pending ?? []).filter((row) => matchesAnyRule(row.description, [rule])).map((row) => row.id);
        if (ids.length > 0) {
          const { error: bulkError } = await supabase
            .from("bank_transactions")
            .update({ status: "ignored", ignored_reason: "rule" })
            .in("id", ids);
          if (bulkError) throw new Error(bulkError.message);
        }
      }
    }

    revalidatePath("/", "layout");
    return {};
  });
}

/** Tira uma transação ignorada da lista e volta para a revisão. */
export async function restoreBankTransaction(id: string): Promise<BankResult> {
  return run(async () => {
    const txId = z.uuid().parse(id);
    const { supabase } = await requireUser();
    const { error } = await supabase
      .from("bank_transactions")
      .update({ status: "new", ignored_reason: null })
      .eq("id", txId)
      .eq("status", "ignored");
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return {};
  });
}

/** Remove uma regra. Vale para as próximas sincronizações; as transações já ignoradas continuam ignoradas. */
export async function removeBankRule(id: string): Promise<BankResult> {
  return run(async () => {
    const ruleId = z.uuid().parse(id);
    const { supabase } = await requireUser();
    const { error } = await supabase.from("bank_rules").delete().eq("id", ruleId);
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return {};
  });
}
