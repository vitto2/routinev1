import type { Database } from "@/types/database.types";
import { addMonths, daysInMonth, formatDisplayDate, monthOf } from "@/lib/dates";
import { formatBRL } from "@/lib/format";

/**
 * Contas pendentes (regras em docs/PLANO_CONTAS.md).
 * - Conta mensal: uma ocorrência por mês, a partir de `start_month`, no dia do vencimento (limitado ao último
 *   dia do mês). Conta avulsa: uma ocorrência, no mês de `due_on`.
 * - Pendente: a ocorrência não tem pagamento registrado. Vencida: pendente com vencimento antes de hoje.
 * - Períodos e datas são comparados como texto (AAAA-MM e AAAA-MM-DD ordenam certo).
 */

export type BillRow = Database["public"]["Tables"]["finance_bills"]["Row"];
export type BillPaymentRow = Database["public"]["Tables"]["finance_bill_payments"]["Row"];

/** Conta mensal some das pendências 12 meses depois do vencimento. Avulsa fica até ser paga ou excluída. */
export const BILL_LOOKBACK_MONTHS = 12;
/** "Vence logo": vencimento de hoje até este número de dias. */
export const DUE_SOON_DAYS = 7;

export type BillOccurrence = {
  bill: BillRow;
  /** mês de referência (AAAA-MM) */
  period: string;
  /** vencimento (AAAA-MM-DD) */
  dueDate: string;
  cents: number;
};

export type PendingItem = BillOccurrence & {
  /** dias até o vencimento: negativo = já venceu, 0 = vence hoje */
  days: number;
  overdue: boolean;
  dueSoon: boolean;
};

/** Dias de `aISO` até `bISO` (b − a). */
export function daysBetween(aISO: string, bISO: string): number {
  const toDays = (iso: string) =>
    Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;
  return Math.round(toDays(bISO) - toDays(aISO));
}

/** Vencimento da conta no período (AAAA-MM), ou null quando ela não vence nesse período. */
export function dueDateFor(bill: BillRow, period: string): string | null {
  if (bill.kind === "once") {
    return bill.due_on && monthOf(bill.due_on) === period ? bill.due_on : null;
  }
  if (bill.due_day == null || !bill.start_month || period < bill.start_month) return null;
  const day = Math.min(bill.due_day, daysInMonth(period));
  return `${period}-${String(day).padStart(2, "0")}`;
}

function occurrenceFor(bill: BillRow, period: string): BillOccurrence | null {
  const dueDate = dueDateFor(bill, period);
  return dueDate ? { bill, period, dueDate, cents: bill.amount_cents } : null;
}

function paidKeys(payments: BillPaymentRow[]): Set<string> {
  return new Set(payments.map((payment) => `${payment.bill_id}|${payment.period}`));
}

/** Períodos mensais a verificar: do início da conta (ou do limite de 12 meses) até o mês atual. */
function monthlyPeriods(startMonth: string, currentPeriod: string): string[] {
  const floor = addMonths(currentPeriod, -BILL_LOOKBACK_MONTHS);
  const first = startMonth > floor ? startMonth : floor;
  const periods: string[] = [];
  for (let period = first; period <= currentPeriod; period = addMonths(period, 1)) periods.push(period);
  return periods;
}

/**
 * Cartão "Contas pendentes": tudo o que não foi pago e venceu até o mês atual (inclusive as vencidas de meses
 * anteriores). Não mostra contas que vencem em meses futuros. Ordenado pelo vencimento, o mais antigo primeiro.
 */
export function pendingBills(input: {
  bills: BillRow[];
  payments: BillPaymentRow[];
  today: string;
}): PendingItem[] {
  const paid = paidKeys(input.payments);
  const currentPeriod = monthOf(input.today);
  const items: PendingItem[] = [];

  for (const bill of input.bills) {
    if (!bill.active) continue;
    let periods: string[] = [];
    if (bill.kind === "once") {
      if (bill.due_on && monthOf(bill.due_on) <= currentPeriod) periods = [monthOf(bill.due_on)];
    } else if (bill.start_month) {
      periods = monthlyPeriods(bill.start_month, currentPeriod);
    }

    for (const period of periods) {
      const occurrence = occurrenceFor(bill, period);
      if (!occurrence || paid.has(`${bill.id}|${period}`)) continue;
      const days = daysBetween(input.today, occurrence.dueDate);
      items.push({ ...occurrence, days, overdue: days < 0, dueSoon: days >= 0 && days <= DUE_SOON_DAYS });
    }
  }

  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.bill.description.localeCompare(b.bill.description));
}

/** Contas do mês (AAAA-MM) que ainda não foram pagas, sem olhar para hoje. Usado no painel do mês. */
export function pendingInMonth(bills: BillRow[], payments: BillPaymentRow[], period: string): BillOccurrence[] {
  const paid = paidKeys(payments);
  const out: BillOccurrence[] = [];
  for (const bill of bills) {
    if (!bill.active) continue;
    const occurrence = occurrenceFor(bill, period);
    if (occurrence && !paid.has(`${bill.id}|${period}`)) out.push(occurrence);
  }
  return out;
}

/** Valor pendente de cada mês a partir de `fromMonth`, em centavos (para somar à projeção). */
export function pendingCentsByMonth(
  bills: BillRow[],
  payments: BillPaymentRow[],
  fromMonth: string,
  count: number,
): number[] {
  return Array.from({ length: count }, (_, i) =>
    pendingInMonth(bills, payments, addMonths(fromMonth, i)).reduce((sum, item) => sum + item.cents, 0),
  );
}

export function pendingTotals(items: PendingItem[]) {
  const overdue = items.filter((item) => item.overdue);
  return {
    count: items.length,
    cents: items.reduce((sum, item) => sum + item.cents, 0),
    overdueCount: overdue.length,
    overdueCents: overdue.reduce((sum, item) => sum + item.cents, 0),
    dueSoonCount: items.filter((item) => item.dueSoon).length,
  };
}

/** Frase para a leitura do mês, quando há conta vencida. */
export function overdueInsight(items: PendingItem[]): string | null {
  const totals = pendingTotals(items);
  if (totals.overdueCount === 0) return null;
  const word = totals.overdueCount === 1 ? "conta vencida" : "contas vencidas";
  return `Há ${formatBRL(totals.overdueCents)} em ${totals.overdueCount} ${word}.`;
}

/** Situação do vencimento, em texto e com o tom que a tela usa (vermelho, âmbar ou neutro). */
export function dueLabel(item: PendingItem): { text: string; tone: "danger" | "warning" | "muted" } {
  if (item.days < 0) {
    const late = -item.days;
    if (late > 30) return { text: `Venceu em ${formatDisplayDate(item.dueDate)}`, tone: "danger" };
    return { text: late === 1 ? "Venceu ontem" : `Venceu há ${late} dias`, tone: "danger" };
  }
  if (item.days === 0) return { text: "Vence hoje", tone: "warning" };
  if (item.dueSoon) return { text: `Vence em ${item.days} ${item.days === 1 ? "dia" : "dias"}`, tone: "warning" };
  if (item.bill.kind === "monthly") return { text: `Vence dia ${Number(item.dueDate.slice(8))}`, tone: "muted" };
  return { text: `Vence em ${formatDisplayDate(item.dueDate)}`, tone: "muted" };
}

/** Texto da programação da conta, para a lista de contas. */
export function scheduleLabel(bill: BillRow): string {
  if (bill.kind === "monthly") return `Todo mês, dia ${bill.due_day}`;
  return bill.due_on ? `Vence em ${formatDisplayDate(bill.due_on)}` : "Sem vencimento";
}
