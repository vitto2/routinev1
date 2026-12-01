import { Landmark } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { financeReady, getFinanceEntries } from "@/lib/data/finance";
import { monthOf, todayISO } from "@/lib/dates";
import { openDebts } from "@/lib/finance/summary";
import { formatBRL, pluralize } from "@/lib/format";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/layout/EmptyState";
import { DebtCard } from "@/components/finance/DebtCard";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

/** Compras parceladas em aberto: quanto falta, em que parcela está e o botão de parcela paga. */
export default async function DividasPage() {
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);

  if (!(await financeReady(supabase))) {
    return (
      <div>
        <PageHeader title="Dívidas" backHref="/financeiro" />
        <FinanceUnavailable />
      </div>
    );
  }

  const currentMonth = monthOf(todayISO(profile.timezone));
  const debts = openDebts(await getFinanceEntries(supabase));
  const total = debts.reduce((sum, debt) => sum + debt.remainingCents, 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Dívidas" backHref="/financeiro" />

      <section className={cn(surfaceVariants({ tone: "hero", padding: "md" }))}>
        <p className="text-sm font-medium text-muted-foreground">Total em aberto</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">{formatBRL(total)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {pluralize(debts.length, "compra parcelada", "compras parceladas")}
        </p>
      </section>

      {debts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Nenhuma dívida em aberto"
          description="Quando uma compra for parcelada, ela aparece aqui com o que ainda falta pagar."
          actionLabel="Registrar compra parcelada"
          actionHref="/financeiro/novo?tipo=saida"
        />
      ) : (
        <ul className="space-y-4">
          {debts.map((debt) => (
            <li key={debt.entry.id}>
              <DebtCard debt={debt} overdue={debt.nextMonth !== null && debt.nextMonth < currentMonth} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
