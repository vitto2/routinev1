import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { billsReady, getBill } from "@/lib/data/bills";
import { monthOf, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/layout/PageHeader";
import { BillDangerActions } from "@/components/finance/BillDangerActions";
import { BillForm } from "@/components/finance/BillForm";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditarContaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);

  if (!(await billsReady(supabase))) {
    return (
      <div>
        <PageHeader title="Editar conta" backHref="/financeiro/contas" />
        <FinanceUnavailable migration="0007_contas_pendentes.sql" title="As contas ainda não estão ativas neste banco." />
      </div>
    );
  }

  const bill = await getBill(supabase, id);
  if (!bill) notFound();

  const today = todayISO(profile.timezone);
  return (
    <div className="space-y-8">
      <PageHeader title="Editar conta" backHref="/financeiro/contas" />
      <BillForm bill={bill} today={today} currentMonth={monthOf(today)} />
      <BillDangerActions bill={bill} />
    </div>
  );
}
