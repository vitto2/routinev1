import Link from "next/link";
import { CalendarDays, CreditCard, Landmark, Plus, Receipt, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { financeReady, getFinanceEntries } from "@/lib/data/finance";
import { billsReady, getActiveBills, getBillPayments } from "@/lib/data/bills";
import { bankReady, countBankReview, getBankConnections } from "@/lib/data/bank";
import { timeAgoLabel } from "@/lib/bank/status";
import { BankCard } from "@/components/bank/BankCard";
import { addMonths, isValidMonth, monthOf, todayISO } from "@/lib/dates";
import { monthInsights, monthSummary, openDebts, upcomingExpenses } from "@/lib/finance/summary";
import { overdueInsight, pendingBills, pendingCentsByMonth, pendingInMonth } from "@/lib/finance/bills";
import { formatBRL } from "@/lib/format";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/layout/EmptyState";
import { BalanceHero } from "@/components/finance/BalanceHero";
import { CategoryList } from "@/components/finance/CategoryList";
import { EntryList } from "@/components/finance/EntryList";
import { FinanceInsights } from "@/components/finance/FinanceInsights";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";
import { MonthSwitch } from "@/components/finance/MonthSwitch";
import { PaymentSplit } from "@/components/finance/PaymentSplit";
import { PendingBillsCard } from "@/components/finance/PendingBillsCard";
import { UpcomingBars } from "@/components/finance/UpcomingBars";
import { ListRow, RowChevron } from "@/components/ui/list-row";
import { IconBadge } from "@/components/ui/icon-badge";
import { Panel } from "@/components/ui/panel";
import { SectionTitle } from "@/components/ui/section-title";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type FilterKey = "todos" | "entradas" | "saidas";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "entradas", label: "Entradas" },
  { key: "saidas", label: "Saídas" },
];

/**
 * Painel do Financeiro. Ordem: contas pendentes (sempre o agora), depois o mês escolhido:
 * saldo, leitura, compromissos, categorias, formas de pagamento, dívidas e lançamentos.
 */
export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; tipo?: string }>;
}) {
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);
  const today = todayISO(profile.timezone);
  const params = await searchParams;
  const month = params.mes && isValidMonth(params.mes) ? params.mes : monthOf(today);
  const filter: FilterKey = params.tipo === "entradas" || params.tipo === "saidas" ? params.tipo : "todos";

  if (!(await financeReady(supabase))) {
    return (
      <div>
        <PageHeader title="Financeiro" />
        <FinanceUnavailable />
      </div>
    );
  }

  const billsOk = await billsReady(supabase);
  const [entries, bills, payments] = await Promise.all([
    getFinanceEntries(supabase),
    billsOk ? getActiveBills(supabase) : Promise.resolve([]),
    billsOk ? getBillPayments(supabase) : Promise.resolve([]),
  ]);

  const bankOk = await bankReady(supabase);
  const bankConnections = bankOk ? await getBankConnections(supabase) : [];
  const bankConnection = bankConnections[0] ?? null;
  const bankPending = bankOk ? await countBankReview(supabase) : 0;

  const summary = monthSummary(entries, month);
  const previous = monthSummary(entries, addMonths(month, -1));
  const pendingProjection = pendingCentsByMonth(bills, payments, month, 6);
  const upcoming = upcomingExpenses(entries, month, 6).map((point, i) => ({
    month: point.month,
    cents: point.cents + pendingProjection[i],
  }));
  const debts = openDebts(entries);
  const pending = pendingBills({ bills, payments, today });
  const monthPending = pendingInMonth(bills, payments, month);
  const monthPendingCents = monthPending.reduce((sum, item) => sum + item.cents, 0);
  const insights = [overdueInsight(pending), ...monthInsights(summary, previous, debts)]
    .filter((line): line is string => Boolean(line))
    .slice(0, 4);
  const totalDebt = debts.reduce((sum, debt) => sum + debt.remainingCents, 0);
  const occurrences = summary.occurrences.filter((o) =>
    filter === "todos" ? true : filter === "entradas" ? o.entry.kind === "income" : o.entry.kind === "expense",
  );

  const hrefFor = (target: string, type: FilterKey = filter) =>
    `/financeiro?mes=${target}${type === "todos" ? "" : `&tipo=${type}`}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financeiro"
        action={
          <Link href="/financeiro/novo" className={buttonVariants({ size: "sm" })}>
            <Plus className="size-4" aria-hidden />
            Novo
          </Link>
        }
      />

      <PendingBillsCard ready={billsOk} hasBills={bills.length > 0} items={pending} today={today} />

      <BankCard
        ready={bankOk}
        connection={
          bankConnection
            ? { institution: bankConnection.institution, lastSync: timeAgoLabel(bankConnection.last_synced_at) }
            : null
        }
        pending={bankPending}
      />

      <MonthSwitch month={month} hrefFor={(target) => hrefFor(target)} />

      {entries.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nenhum lançamento ainda"
          description="Registre entradas e saídas. Compras parceladas e gastos fixos entram na projeção dos próximos meses."
          actionLabel="Registrar lançamento"
          actionHref="/financeiro/novo"
        />
      ) : null}

      <BalanceHero summary={summary} pendingCount={monthPending.length} pendingCents={monthPendingCents} />

      {insights.length > 0 ? <FinanceInsights lines={insights} /> : null}

      <Panel icon={CalendarDays} title="Próximos 6 meses" description="Saídas previstas: parcelas, fixos e contas a pagar.">
        <UpcomingBars points={upcoming} current={month} />
      </Panel>

      {summary.expenseByCategory.length > 0 ? (
        <Panel icon={Receipt} title="Gastos por categoria">
          <CategoryList items={summary.expenseByCategory} />
        </Panel>
      ) : null}

      {summary.expenseByPayment.length > 0 ? (
        <Panel icon={CreditCard} title="Formas de pagamento" description="Como as saídas do mês foram pagas.">
          <PaymentSplit items={summary.expenseByPayment} />
        </Panel>
      ) : null}

      <ListRow
        href="/financeiro/dividas"
        leading={<IconBadge icon={Landmark} tone="warning" />}
        title="Dívidas parceladas"
        subtitle={
          debts.length > 0
            ? `${formatBRL(totalDebt)} em ${debts.length} ${debts.length === 1 ? "compra" : "compras"}`
            : "Nenhuma compra parcelada em aberto"
        }
        trailing={<RowChevron />}
      />

      <section className="space-y-4">
        <SectionTitle>Lançamentos</SectionTitle>
        <nav aria-label="Filtrar lançamentos" className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <Link
              key={item.key}
              href={hrefFor(month, item.key)}
              aria-current={filter === item.key ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-medium transition-colors duration-150",
                filter === item.key
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input bg-background/55 text-foreground backdrop-blur-xl hover:bg-accent/70",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {occurrences.length > 0 ? (
          <EntryList occurrences={occurrences} />
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum lançamento neste mês.</p>
        )}
      </section>
    </div>
  );
}
