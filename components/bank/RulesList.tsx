"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";
import { surfaceVariants } from "@/components/ui/surface";
import { removeBankRule } from "@/lib/actions/bank";
import { cn } from "@/lib/utils";

/** Descrições que você mandou ignorar sempre. Remover vale para as próximas sincronizações. */
export function RulesList({ rules }: { rules: { id: string; match_text: string }[] }) {
  return (
    <ul className="space-y-2">
      {rules.map((rule) => (
        <RuleRow key={rule.id} id={rule.id} text={rule.match_text} />
      ))}
    </ul>
  );
}

function RuleRow({ id, text }: { id: string; text: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const result = await settle(() => removeBankRule(id));
      if (result.ok) toast.success("Regra removida. Vale para as próximas sincronizações.");
      else toast.error(result.message);
      router.refresh();
    });
  }

  return (
    <li>
      <div className={cn(surfaceVariants({ tone: "inset", padding: "row" }), "flex items-center gap-3")}>
        <p className="min-w-0 flex-1 truncate text-sm">
          Descrição com: <span className="font-medium">{text}</span>
        </p>
        <Button type="button" size="sm" variant="ghost" onClick={remove} disabled={pending}>
          Remover
        </Button>
      </div>
    </li>
  );
}
