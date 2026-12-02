"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { dueDateFor } from "@/lib/finance/bills";
import { billPaymentSchema, billSchema, type BillData, type BillInput, type BillPaymentInput } from "@/lib/validation/bills";

/** Colunas gravadas a partir dos dados validados. Conta mensal não tem data fixa; avulsa não tem dia. */
function toColumns(data: BillData) {
  const monthly = data.kind === "monthly";
  return {
    description: data.description,
    amount_cents: data.amount_cents,
    category: data.category,
    payment_method: data.payment_method,
    kind: data.kind,
    due_day: monthly ? (data.due_day ?? null) : null,
    start_month: monthly ? (data.start_month ?? null) : null,
    due_on: monthly ? null : (data.due_on ?? null),
    note: data.note?.trim() ? data.note.trim() : null,
  };
}

export async function createBill(input: BillInput) {
  const { supabase, user } = await requireUser();
  const data = billSchema.parse(input);

  const { error } = await supabase.from("finance_bills").insert({ user_id: user.id, ...toColumns(data) });
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

/** Mudar o valor afeta só os períodos ainda não pagos: os pagos mantêm o valor do lançamento. */
export async function updateBill(id: string, input: BillInput) {
  const { supabase } = await requireUser();
  const billId = z.uuid().parse(id);
  const data = billSchema.parse(input);

  const { error } = await supabase.from("finance_bills").update(toColumns(data)).eq("id", billId);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

/** Encerra a conta: ela deixa de gerar pendências e projeções. O histórico continua. */
export async function archiveBill(id: string) {
  const { supabase } = await requireUser();
  const billId = z.uuid().parse(id);

  const { error } = await supabase.from("finance_bills").update({ active: false }).eq("id", billId);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

/** Exclui a conta e os registros de pagamento. As saídas já criadas continuam no histórico. */
export async function deleteBill(id: string) {
  const { supabase } = await requireUser();
  const billId = z.uuid().parse(id);

  const { error } = await supabase.from("finance_bills").delete().eq("id", billId);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}

/**
 * Paga uma conta num período: cria a saída no Financeiro e registra o pagamento ligado a ela.
 * Se o registro do pagamento falhar, a saída é desfeita, para não ficar uma saída solta.
 */
export async function payBill(billId: string, period: string, input: BillPaymentInput) {
  const { supabase, user } = await requireUser();
  const id = z.uuid().parse(billId);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error("Período inválido");
  const data = billPaymentSchema.parse(input);

  const { data: bill, error: billError } = await supabase.from("finance_bills").select("*").eq("id", id).maybeSingle();
  if (billError) throw new Error(billError.message);
  if (!bill) throw new Error("Conta não encontrada");
  if (!dueDateFor(bill, period)) throw new Error("Esta conta não vence nesse mês");

  const { data: existing, error: existingError } = await supabase
    .from("finance_bill_payments")
    .select("id")
    .eq("bill_id", id)
    .eq("period", period)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing) throw new Error("Esta conta já foi paga neste mês");

  const { data: entry, error: entryError } = await supabase
    .from("finance_entries")
    .insert({
      user_id: user.id,
      kind: "expense",
      description: bill.description,
      amount_cents: data.amount_cents,
      category: bill.category,
      payment_method: data.payment_method,
      occurred_on: data.paid_on,
      recurring: false,
      installments_total: null,
      installment_current: null,
      note: "Pagamento de conta",
    })
    .select("id")
    .single();
  if (entryError) throw new Error(entryError.message);

  const { error: paymentError } = await supabase
    .from("finance_bill_payments")
    .insert({ user_id: user.id, bill_id: id, period, entry_id: entry.id });
  if (paymentError) {
    await supabase.from("finance_entries").delete().eq("id", entry.id);
    throw new Error(paymentError.message);
  }

  revalidatePath("/", "layout");
  return { entryId: entry.id };
}

/** Desfaz um pagamento: apagar a saída remove o registro do pagamento (cascata). A conta volta a pendente. */
export async function undoBillPayment(entryId: string) {
  const { supabase } = await requireUser();
  const id = z.uuid().parse(entryId);

  const { error } = await supabase.from("finance_entries").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/", "layout");
}
