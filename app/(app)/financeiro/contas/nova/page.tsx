import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { billsReady } from "@/lib/data/bills";
import { monthOf, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/layout/PageHeader";
import { BillForm } from "@/components/finance/BillForm";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";

export default async function NovaContaPage() {
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);
  const today = todayISO(profile.timezone);

  if (!(await billsReady(supabase))) {
    return (
      <div>
        <PageHeader title="Nova conta" backHref="/financeiro/contas" />
        <FinanceUnavailable migration="0007_contas_pendentes.sql" title="As contas ainda não estão ativas neste banco." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Nova conta" backHref="/financeiro/contas" />
      <BillForm today={today} currentMonth={monthOf(today)} />
    </div>
  );
}
