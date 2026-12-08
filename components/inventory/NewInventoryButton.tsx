"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { createInventory } from "@/lib/actions/inventory";
import { defaultInventoryName } from "@/lib/inventory/format";
import { Button } from "@/components/ui/button";

/** Cria um inventário com o nome do dia e hora e abre a tela de leitura dele. */
export function NewInventoryButton({ label = "Iniciar inventário", className }: { label?: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      try {
        const id = await createInventory(defaultInventoryName(new Date()));
        router.push(`/inventarios/${id}`);
      } catch {
        toast.error("Não foi possível iniciar o inventário. Tente de novo.");
      }
    });

  return (
    <Button size="lg" className={className} disabled={pending} onClick={run}>
      <ClipboardList aria-hidden />
      {pending ? "Abrindo…" : label}
    </Button>
  );
}
