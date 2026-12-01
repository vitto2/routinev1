import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { financeReady } from "@/lib/data/finance";
import { todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/layout/PageHeader";
import { FinanceForm } from "@/components/finance/FinanceForm";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";

export default async function NovoLancamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string }>;
}) {
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);
  const { tipo } = await searchParams;

  if (!(await financeReady(supabase))) {
    return (
      <div>
        <PageHeader title="Novo lançamento" backHref="/financeiro" />
        <FinanceUnavailable />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Novo lançamento" backHref="/financeiro" />
      <FinanceForm today={todayISO(profile.timezone)} defaultKind={tipo === "entrada" ? "income" : "expense"} />
    </div>
  );
}
