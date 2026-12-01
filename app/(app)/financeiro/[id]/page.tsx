import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { financeReady, getFinanceEntry } from "@/lib/data/finance";
import { todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/layout/PageHeader";
import { DeleteFinanceButton } from "@/components/finance/DeleteFinanceButton";
import { FinanceForm } from "@/components/finance/FinanceForm";
import { FinanceUnavailable } from "@/components/finance/FinanceUnavailable";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditarLancamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);

  if (!(await financeReady(supabase))) {
    return (
      <div>
        <PageHeader title="Editar lançamento" backHref="/financeiro" />
        <FinanceUnavailable />
      </div>
    );
  }

  const entry = await getFinanceEntry(supabase, id);
  if (!entry) notFound();

  return (
    <div className="space-y-8">
      <PageHeader title="Editar lançamento" backHref="/financeiro" />
      <FinanceForm entry={entry} today={todayISO(profile.timezone)} defaultKind={entry.kind} />
      <DeleteFinanceButton id={entry.id} parcelado={entry.installments_total != null} />
    </div>
  );
}
