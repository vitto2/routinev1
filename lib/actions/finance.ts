"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { financeEntrySchema, type FinanceEntryData, type FinanceEntryInput } from "@/lib/validation/finance";

/** Colunas gravadas a partir dos dados validados. Parcelado e fixo nunca ficam juntos. */
function toColumns(data: FinanceEntryData) {
  const parcelado = data.installments_total != null;
  return {
    kind: data.kind,
    description: data.description,
    amount_cents: data.amount_cents,
    category: data.category,
    payment_method: data.payment_method,
    occurred_on: data.occurred_on,
    recurring: parcelado ? false : data.recurring,
    installments_total: parcelado ? data.installments_total : null,
    installment_current: parcelado ? data.installment_current : null,
    note: data.note?.trim() ? data.note.trim() : null,
  };
}

export async function createFinanceEntry(input: FinanceEntryInput) {
  const { supabase, user } = await requireUser();
  const data = financeEntrySchema.parse(input);

  const { error } = await supabase.from("finance_entries").insert({ user_id: user.id, ...toColumns(data) });
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

export async function updateFinanceEntry(id: string, input: FinanceEntryInput) {
  const { supabase } = await requireUser();
  const data = financeEntrySchema.parse(input);

  const { error } = await supabase.from("finance_entries").update(toColumns(data)).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

export async function deleteFinanceEntry(id: string) {
  const { supabase } = await requireUser();

  const { error } = await supabase.from("finance_entries").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

/** Marca mais uma parcela como feita (k + 1, até N). Não cria lançamento: a projeção já conta a parcela. */
export async function registerInstallmentPaid(id: string) {
  const { supabase } = await requireUser();

  const { data: row, error: readError } = await supabase
    .from("finance_entries")
    .select("installments_total, installment_current")
    .eq("id", id)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!row || row.installments_total == null) throw new Error("Esta compra não é parcelada");

  const next = (row.installment_current ?? 0) + 1;
  if (next > row.installments_total) throw new Error("Todas as parcelas já foram registradas");

  const { error } = await supabase.from("finance_entries").update({ installment_current: next }).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}
