import Link from "next/link";
import { Plus, Receipt } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { getFinanceEntries } from "@/lib/data/finance";
import { billsReady, getActiveBills, getBillPayments } from "@/lib/data/bills";
import { formatDisplayDate, monthOf, todayISO } from "@/lib/dates";
import { dueLabel, pendingBills, pendingTotals, scheduleLabel } from "@/lib/finance/bills";
import { findCategory } from "@/lib/finance/catalog";
import { formatBRL, pluralize } from "@/lib/format";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/layout/EmptyState";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";
import { PayBillButton } from "@/components/finance/PayBillButton";
import { UndoPaymentButton } from "@/components/finance/UndoPaymentButton";
import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow, RowChevron } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { SectionTitle } from "@/components/ui/section-title";
import { buttonVariants } from "@/components/ui/button";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

const LABEL_TONE = {
  danger: "text-destructive",
  warning: "text-warning",
  muted: "text-muted-foreground",
} as const;

/** Contas: o que está pendente, o que foi pago neste mês (com Desfazer) e todas as contas cadastradas. */
export default async function ContasPage() {
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);
  const today = todayISO(profile.timezone);
  const period = monthOf(today);

  if (!(await billsReady(supabase))) {
    return (
      <div>
        <PageHeader title="Contas" backHref="/financeiro" />
        <FinanceUnavailable migration="0007_contas_pendentes.sql" title="As contas ainda não estão ativas neste banco." />
      </div>
    );
  }

  const [bills, payments, entries] = await Promise.all([
    getActiveBills(supabase),
    getBillPayments(supabase),
    getFinanceEntries(supabase),
  ]);
  const pending = pendingBills({ bills, payments, today });
  const totals = pendingTotals(pending);

  const billById = new Map(bills.map((bill) => [bill.id, bill]));
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  const paidThisMonth = [];
  for (const payment of payments) {
    const bill = billById.get(payment.bill_id);
    const entry = entryById.get(payment.entry_id);
    if (payment.period === period && bill && entry) paidThisMonth.push({ payment, bill, entry });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        backHref="/financeiro"
        action={
          <Link href="/financeiro/contas/nova" className={buttonVariants({ size: "sm" })}>
            <Plus className="size-4" aria-hidden />
            Nova
          </Link>
        }
      />

      <section className={cn(surfaceVariants({ tone: "hero", padding: "md" }))}>
        <p className="text-sm font-medium text-muted-foreground">Pendentes</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{formatBRL(totals.cents)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {pluralize(totals.count, "conta", "contas")}
          {totals.overdueCount > 0 ? ` · ${pluralize(totals.overdueCount, "vencida", "vencidas")}` : ""}
        </p>
      </section>

      <section className="space-y-3">
        <SectionTitle>Pendentes</SectionTitle>
        {bills.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nenhuma conta cadastrada"
            description="Cadastre contas fixas (luz, água, internet) e avulsas (IPVA). Elas ficam pendentes até serem pagas."
            actionLabel="Cadastrar conta"
            actionHref="/financeiro/contas/nova"
          />
        ) : pending.length === 0 ? (
          <Notice icon={Receipt} tone="success" badge="success" role="status">
            <p className="font-semibold">Tudo em dia.</p>
          </Notice>
        ) : (
          <ul className="space-y-2">
            {pending.map((item) => {
              const label = dueLabel(item);
              const category = findCategory(item.bill.category);
              return (
                <li key={`${item.bill.id}-${item.period}`}>
                  <div className={cn(surfaceVariants({ tone: item.overdue ? "danger" : "card", padding: "row" }), "flex items-center gap-3")}>
                    <IconBadge icon={category.icon} tone={category.tone} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{item.bill.description}</p>
                      <p className={cn("text-xs", LABEL_TONE[label.tone])}>{label.text}</p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">{formatBRL(item.cents)}</span>
                    <PayBillButton
                      billId={item.bill.id}
                      period={item.period}
                      description={item.bill.description}
                      amountCents={item.cents}
                      paymentMethod={item.bill.payment_method}
                      today={today}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {paidThisMonth.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle>Pagas neste mês</SectionTitle>
          <ul className="space-y-2">
            {paidThisMonth.map(({ payment, bill, entry }) => (
              <li key={payment.id}>
                <div className={cn(surfaceVariants({ tone: "success", padding: "row" }), "flex items-center gap-3")}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{bill.description}</p>
                    <p className="text-xs text-muted-foreground">Pago em {formatDisplayDate(entry.occurred_on)}</p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{formatBRL(entry.amount_cents)}</span>
                  <UndoPaymentButton entryId={entry.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {bills.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle>Suas contas</SectionTitle>
          <ul className="space-y-2">
            {bills.map((bill) => {
              const category = findCategory(bill.category);
              return (
                <li key={bill.id}>
                  <ListRow
                    href={`/financeiro/contas/${bill.id}`}
                    leading={<IconBadge icon={category.icon} tone={category.tone} />}
                    title={bill.description}
                    subtitle={`${scheduleLabel(bill)} · ${formatBRL(bill.amount_cents)}`}
                    trailing={<RowChevron />}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
