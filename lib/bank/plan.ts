import { calendarDate, classifyTransaction, type PluggyInstallments } from "@/lib/bank/normalize";
import { matchesAnyRule } from "@/lib/bank/reconcile";
import { addDaysISO } from "@/lib/dates";
import type {
  BankAccountKind,
  BankIgnoredReason,
  BankTransactionStatus,
  FinanceKind,
  FinancePaymentMethod,
} from "@/types/database.types";

/** Transação como o Pluggy devolve (só os campos usados). */
export type PluggyTransactionInput = {
  id: string;
  description?: string | null;
  amount: number;
  date: string;
  status: string;
  creditCardMetadata?: PluggyInstallments;
};

/** Linha pronta para gravar em bank_transactions (falta user_id e connection_id). */
export type PlannedTransaction = {
  external_id: string;
  account_kind: BankAccountKind;
  kind: FinanceKind;
  amount_cents: number;
  occurred_on: string;
  description: string;
  category: string;
  payment_method: FinancePaymentMethod;
  installment_label: string | null;
  status: BankTransactionStatus;
  ignored_reason: BankIgnoredReason | null;
};

/**
 * Converte as transações de uma conta em linhas para revisão.
 * Só entra o que já liquidou (POSTED): o pendente pode trocar de identificador quando liquida, e duplicaria.
 * As regras do usuário (descrições que ele sempre ignora) valem para os imports seguintes.
 */
export function planImport(
  transactions: PluggyTransactionInput[],
  options: { accountType: string; timeZone: string; rules: string[] },
): PlannedTransaction[] {
  const planned: PlannedTransaction[] = [];
  for (const tx of transactions) {
    if (tx.status.toUpperCase() !== "POSTED") continue;
    const description = (tx.description ?? "").trim().slice(0, 200) || "Sem descrição";
    const classified = classifyTransaction({
      accountType: options.accountType,
      amount: tx.amount,
      description,
      installments: tx.creditCardMetadata,
    });
    if (!classified) continue;

    const byRule = classified.status === "new" && matchesAnyRule(description, options.rules);
    planned.push({
      external_id: tx.id,
      account_kind: classified.accountKind,
      kind: classified.kind,
      amount_cents: classified.amountCents,
      occurred_on: calendarDate(tx.date, options.timeZone),
      description,
      category: classified.category,
      payment_method: classified.paymentMethod,
      installment_label: classified.installmentLabel,
      status: byRule ? "ignored" : classified.status,
      ignored_reason: byRule ? "rule" : classified.ignoredReason,
    });
  }
  return planned;
}

/**
 * Janela de busca. Primeira vez: 60 dias. Depois: desde a última sincronização, com 5 dias de sobra,
 * para pegar o que liquidou depois. Transações já importadas não se repetem (identificador único).
 */
export function importWindow(
  lastSyncedDate: string | null,
  today: string,
): { dateFrom: string; dateTo: string } {
  const dateFrom = lastSyncedDate ? addDaysISO(lastSyncedDate, -5) : addDaysISO(today, -60);
  return { dateFrom, dateTo: today };
}
