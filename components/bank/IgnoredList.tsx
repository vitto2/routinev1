"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";
import { surfaceVariants } from "@/components/ui/surface";
import { restoreBankTransaction } from "@/lib/actions/bank";
import { ignoredReasonLabel } from "@/lib/bank/status";
import { formatDisplayDate } from "@/lib/dates";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database.types";

type Tx = Database["public"]["Tables"]["bank_transactions"]["Row"];

/** Transações ignoradas. "Restaurar" devolve a transação para a revisão. */
export function IgnoredList({ items }: { items: Tx[] }) {
  return (
    <ul className="space-y-2">
      {items.map((tx) => (
        <IgnoredRow key={tx.id} tx={tx} />
      ))}
    </ul>
  );
}

function IgnoredRow({ tx }: { tx: Tx }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function restore() {
    startTransition(async () => {
      const result = await settle(() => restoreBankTransaction(tx.id));
      if (result.ok) toast.success("A transação voltou para revisar");
      else toast.error(result.message);
      router.refresh();
    });
  }

  return (
    <li>
      <div className={cn(surfaceVariants({ tone: "inset", padding: "row" }), "flex items-center gap-3")}>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{tx.description}</p>
          <p className="text-xs text-muted-foreground">
            {formatDisplayDate(tx.occurred_on)} · {ignoredReasonLabel(tx.ignored_reason)}
          </p>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{formatBRL(tx.amount_cents)}</span>
        <Button type="button" size="sm" variant="outline" onClick={restore} disabled={pending}>
          Restaurar
        </Button>
      </div>
    </li>
  );
}
