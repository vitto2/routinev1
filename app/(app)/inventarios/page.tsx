import { ClipboardList } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { getInventories, inventoriesReady } from "@/lib/data/inventory";
import { stampOf } from "@/lib/inventory/format";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/layout/EmptyState";
import { NewInventoryButton } from "@/components/inventory/NewInventoryButton";
import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow, RowChevron } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";
import { SectionTitle } from "@/components/ui/section-title";

export default async function InventariosPage() {
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);

  if (!(await inventoriesReady(supabase))) {
    return (
      <div>
        <PageHeader title="Inventários" backHref="/scanner" />
        <Notice icon={ClipboardList} tone="warning" badge="warning" role="status">
          <p>
            Os inventários ainda não estão disponíveis: falta executar a migration{" "}
            <code>0010_inventarios.sql</code> no Supabase. O restante do app segue normal.
          </p>
        </Notice>
      </div>
    );
  }

  const inventories = await getInventories(supabase);
  const open = inventories.filter((inv) => inv.status === "open");
  const paused = inventories.filter((inv) => inv.status === "paused");
  const closed = inventories.filter((inv) => inv.status === "closed");
  const tz = profile.timezone;

  const countText = (n: number) => (n === 1 ? "1 equipamento" : `${n} equipamentos`);

  const row = (inv: (typeof inventories)[number]) => (
    <li key={inv.id}>
      <ListRow
        href={`/inventarios/${inv.id}`}
        leading={<IconBadge icon={ClipboardList} tone={inv.status === "open" ? "primary" : "muted"} />}
        title={inv.name}
        subtitle={`Criado em ${stampOf(new Date(inv.created_at), tz)} · ${countText(inv.itemCount)} · ${
          inv.status === "open"
            ? "em andamento"
            : inv.status === "paused"
              ? "pausado"
              : `encerrado em ${stampOf(new Date(inv.closed_at ?? inv.created_at), tz)}`
        }`}
        trailing={<RowChevron />}
      />
    </li>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Inventários" backHref="/scanner" />
      <NewInventoryButton className="w-full" />

      {inventories.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhum inventário ainda"
          description="Toque em Iniciar inventário para começar a ler os equipamentos."
        />
      ) : (
        <>
          {open.length > 0 ? (
            <section className="space-y-3">
              <SectionTitle>Em andamento</SectionTitle>
              <ul className="space-y-2">{open.map(row)}</ul>
            </section>
          ) : null}
          {paused.length > 0 ? (
            <section className="space-y-3">
              <SectionTitle>Pausados</SectionTitle>
              <ul className="space-y-2">{paused.map(row)}</ul>
            </section>
          ) : null}
          {closed.length > 0 ? (
            <section className="space-y-3">
              <SectionTitle>Encerrados</SectionTitle>
              <ul className="space-y-2">{closed.map(row)}</ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
