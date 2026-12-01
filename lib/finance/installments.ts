import { addMonths, monthOf } from "@/lib/dates";

/**
 * Regras das compras parceladas. Convenções (veja docs/PLANO_FINANCEIRO.md):
 * - "parcela atual" k: as parcelas de 1 a k já aconteceram (pagas ou na fatura). Faltam N − k.
 * - a parcela i cai no mês da compra + (i − 1).
 * - cada parcela vale floor(total / N); a última recebe o resto dos centavos, então a soma é exata.
 */

export type ParcelPlan = {
  amount_cents: number;
  installments_total: number;
  installment_current: number;
  occurred_on: string;
};

export function isInstallment<T extends { installments_total: number | null; installment_current: number | null }>(
  entry: T,
): entry is T & { installments_total: number; installment_current: number } {
  return entry.installments_total !== null && entry.installment_current !== null;
}

/** Valor de cada uma das N parcelas, em centavos. A última leva o resto. */
export function installmentValues(totalCents: number, count: number): number[] {
  const base = Math.floor(totalCents / count);
  const values = Array.from({ length: count }, () => base);
  values[count - 1] = totalCents - base * (count - 1);
  return values;
}

/** "AAAA-MM" em meses absolutos, para subtrair meses sem erro de calendário. */
export function monthNumber(month: string): number {
  const [year, mon] = month.split("-").map(Number);
  return year * 12 + (mon - 1);
}

/** Meses de `from` até `to` (0 = mesmo mês; negativo = `to` vem antes). */
export function monthsBetween(from: string, to: string): number {
  return monthNumber(to) - monthNumber(from);
}

/** Quanto ainda falta pagar: parcelas k+1 até N. */
export function remainingParcels(entry: ParcelPlan): { count: number; cents: number } {
  const values = installmentValues(entry.amount_cents, entry.installments_total);
  const rest = values.slice(entry.installment_current);
  return { count: rest.length, cents: rest.reduce((sum, value) => sum + value, 0) };
}

/** Mês da próxima parcela a vencer (k + 1), ou null se a compra já foi quitada. */
export function nextDueMonth(entry: ParcelPlan): string | null {
  if (entry.installment_current >= entry.installments_total) return null;
  return addMonths(monthOf(entry.occurred_on), entry.installment_current);
}

/** Mês da última parcela (N). */
export function lastParcelMonth(entry: ParcelPlan): string {
  return addMonths(monthOf(entry.occurred_on), entry.installments_total - 1);
}
