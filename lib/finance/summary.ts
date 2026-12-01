import type { Database } from "@/types/database.types";
import { addMonths, daysInMonth, monthOf } from "@/lib/dates";
import { formatBRL } from "@/lib/format";
import { findCategory, findPayment } from "@/lib/finance/catalog";
import {
  installmentValues,
  isInstallment,
  lastParcelMonth,
  monthsBetween,
  nextDueMonth,
  remainingParcels,
} from "@/lib/finance/installments";

export type FinanceEntry = Database["public"]["Tables"]["finance_entries"]["Row"];

/**
 * single: lançamento simples no próprio mês · recurring: fixo mensal · done / pending: parcela
 * que já aconteceu (i ≤ k) ou ainda vai acontecer (i > k).
 */
export type OccurrenceStatus = "single" | "recurring" | "done" | "pending";

export type Occurrence = {
  entry: FinanceEntry;
  /** mês (AAAA-MM) a que a ocorrência pertence */
  month: string;
  cents: number;
  status: OccurrenceStatus;
  parcel: { index: number; total: number } | null;
};

export type Share = { key: string; cents: number; percent: number };

export type MonthSummary = {
  month: string;
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
  expenseByCategory: Share[];
  expenseByPayment: Share[];
  occurrences: Occurrence[];
};

export type OpenDebt = {
  entry: FinanceEntry;
  /** valor da parcela (a última pode ter alguns centavos a mais) */
  parcelCents: number;
  remainingCents: number;
  remainingCount: number;
  /** mês da próxima parcela a vencer */
  nextMonth: string | null;
  /** mês da última parcela */
  lastMonth: string;
  paid: number;
  total: number;
};

/** Dia da ocorrência no mês: o dia da compra, limitado ao último dia do mês (31 vira 30 em abril). */
export function occurrenceDate(entry: FinanceEntry, month: string): string {
  const day = Number(entry.occurred_on.slice(8, 10));
  const last = daysInMonth(month);
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Tudo o que conta num mês: parcelas que caem nele, fixos e lançamentos simples. */
export function occurrencesInMonth(entries: FinanceEntry[], month: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const entry of entries) {
    const diff = monthsBetween(monthOf(entry.occurred_on), month);
    if (isInstallment(entry)) {
      const index = diff + 1;
      if (index < 1 || index > entry.installments_total) continue;
      out.push({
        entry,
        month,
        cents: installmentValues(entry.amount_cents, entry.installments_total)[index - 1],
        status: index <= entry.installment_current ? "done" : "pending",
        parcel: { index, total: entry.installments_total },
      });
    } else if (entry.recurring) {
      if (diff >= 0) out.push({ entry, month, cents: entry.amount_cents, status: "recurring", parcel: null });
    } else if (diff === 0) {
      out.push({ entry, month, cents: entry.amount_cents, status: "single", parcel: null });
    }
  }
  return out;
}

/** Partes de um total em percentuais inteiros, da maior para a menor. */
export function shares(parts: Map<string, number>, total: number): Share[] {
  return [...parts.entries()]
    .map(([key, cents]) => ({ key, cents, percent: total > 0 ? Math.round((cents / total) * 100) : 0 }))
    .sort((a, b) => b.cents - a.cents);
}

export function monthSummary(entries: FinanceEntry[], month: string): MonthSummary {
  const occurrences = occurrencesInMonth(entries, month);
  let incomeCents = 0;
  let expenseCents = 0;
  const byCategory = new Map<string, number>();
  const byPayment = new Map<string, number>();

  for (const o of occurrences) {
    if (o.entry.kind === "income") {
      incomeCents += o.cents;
      continue;
    }
    expenseCents += o.cents;
    byCategory.set(o.entry.category, (byCategory.get(o.entry.category) ?? 0) + o.cents);
    byPayment.set(o.entry.payment_method, (byPayment.get(o.entry.payment_method) ?? 0) + o.cents);
  }

  return {
    month,
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    expenseByCategory: shares(byCategory, expenseCents),
    expenseByPayment: shares(byPayment, expenseCents),
    occurrences,
  };
}

/** Saídas previstas para `count` meses, a partir de `fromMonth` (parcelas e fixos incluídos). */
export function upcomingExpenses(entries: FinanceEntry[], fromMonth: string, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(fromMonth, i);
    const cents = occurrencesInMonth(entries, month)
      .filter((o) => o.entry.kind === "expense")
      .reduce((sum, o) => sum + o.cents, 0);
    return { month, cents };
  });
}

/** Compras parceladas com parcelas ainda a vencer, da que termina primeiro para a que termina depois. */
export function openDebts(entries: FinanceEntry[]): OpenDebt[] {
  const debts: OpenDebt[] = [];
  for (const entry of entries) {
    if (!isInstallment(entry) || entry.installment_current >= entry.installments_total) continue;
    const remaining = remainingParcels(entry);
    debts.push({
      entry,
      parcelCents: installmentValues(entry.amount_cents, entry.installments_total)[0],
      remainingCents: remaining.cents,
      remainingCount: remaining.count,
      nextMonth: nextDueMonth(entry),
      lastMonth: lastParcelMonth(entry),
      paid: entry.installment_current,
      total: entry.installments_total,
    });
  }
  return debts.sort((a, b) => a.lastMonth.localeCompare(b.lastMonth));
}

/** Leitura do mês, em até quatro frases. Só fatos calculados; nada de conselho. */
export function monthInsights(current: MonthSummary, previous: MonthSummary, debts: OpenDebt[]): string[] {
  const lines: string[] = [];

  if (previous.expenseCents > 0 && current.expenseCents > 0) {
    const change = Math.round(((current.expenseCents - previous.expenseCents) / previous.expenseCents) * 100);
    lines.push(
      Math.abs(change) < 1
        ? "As saídas ficaram estáveis em relação ao mês anterior."
        : `As saídas ${change > 0 ? "subiram" : "caíram"} ${Math.abs(change)}% em relação ao mês anterior.`,
    );
  }

  const top = current.expenseByCategory[0];
  if (top) {
    lines.push(`${findCategory(top.key).label} foi o maior gasto: ${formatBRL(top.cents)} (${top.percent}% das saídas).`);
  }

  const method = current.expenseByPayment[0];
  if (method && method.percent >= 50) {
    lines.push(`${findPayment(method.key).label} concentrou ${method.percent}% das saídas.`);
  }

  if (debts.length > 0) {
    const total = debts.reduce((sum, debt) => sum + debt.remainingCents, 0);
    const count = debts.length === 1 ? "compra parcelada" : "compras parceladas";
    lines.push(`Você tem ${formatBRL(total)} em ${debts.length} ${count} para pagar.`);
  }

  if (current.balanceCents < 0) {
    lines.push(`No mês, as saídas passaram das entradas em ${formatBRL(-current.balanceCents)}.`);
  }

  return lines.slice(0, 4);
}
