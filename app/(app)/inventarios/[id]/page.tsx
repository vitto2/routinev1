import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/data/profile";
import { getInventory, getInventoryItems } from "@/lib/data/inventory";
import { PageHeader } from "@/components/layout/PageHeader";
import { RenameInventoryButton } from "@/components/inventory/RenameInventoryDialog";
import { InventoryPanel } from "@/components/inventory/InventoryPanel";

export default async function InventarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  const profile = await getOrCreateProfile(supabase, user.id);

  const inventory = await getInventory(supabase, id);
  if (!inventory) notFound();
  const items = await getInventoryItems(supabase, id);

  return (
    <div>
      <PageHeader
        title={inventory.name}
        backHref="/inventarios"
        action={<RenameInventoryButton inventoryId={inventory.id} name={inventory.name} />}
      />
      <InventoryPanel
        inventory={{
          id: inventory.id,
          name: inventory.name,
          status: inventory.status,
          closed_at: inventory.closed_at,
          createdAt: inventory.created_at,
        }}
        initialItems={items.map((item) => ({
          id: item.id,
          code: item.code,
          format: item.format,
          scanned_at: item.scanned_at,
        }))}
        timezone={profile.timezone}
      />
    </div>
  );
}
