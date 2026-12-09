"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { createInventory } from "@/lib/actions/inventory";
import { defaultInventoryName } from "@/lib/inventory/format";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

/**
 * Cria um inventário e abre a tela de leitura dele. O nome é opcional: sem ele, vale o do dia e hora
 * ("Inventário 08/12 10:30"), que aparece como sugestão no campo.
 */
export function NewInventoryButton({ label = "Iniciar inventário", className }: { label?: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const suggested = defaultInventoryName(new Date());

  const run = () =>
    start(async () => {
      try {
        const id = await createInventory(name.trim() || suggested);
        router.push(`/inventarios/${id}`);
      } catch {
        toast.error("Não foi possível iniciar o inventário. Tente de novo.");
      }
    });

  return (
    <div className="space-y-3">
      <Field id="new-inventory-name" label="Nome" optionalHint>
        {(props) => (
          <Input
            {...props}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={suggested}
            maxLength={120}
          />
        )}
      </Field>
      <Button size="lg" className={className} disabled={pending} onClick={run}>
        <ClipboardList aria-hidden />
        {pending ? "Abrindo…" : label}
      </Button>
    </div>
  );
}
