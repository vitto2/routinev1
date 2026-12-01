"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { registerInstallmentPaid } from "@/lib/actions/finance";
import { monthLabel } from "@/lib/dates";
import { findCategory } from "@/lib/finance/catalog";
import type { OpenDebt } from "@/lib/finance/summary";
import { formatBRL, pluralize } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

/**
 * Uma compra parcelada: progresso, o que falta e o botão para registrar a parcela paga.
 * `overdue`: a parcela do mês anterior ainda não foi registrada.
 */
export function DebtCard({ debt, overdue = false }: { debt: OpenDebt; overdue?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const category = findCategory(debt.entry.category);
  const percent = Math.round((debt.paid / debt.total) * 100);

  function markPaid() {
    startTransition(async () => {
      try {
        await registerInstallmentPaid(debt.entry.id);
        toast.success(`Parcela ${debt.paid + 1} de ${debt.total} registrada`);
        router.refresh();
      } catch {
        toast.error("Não foi possível registrar a parcela. Tente de novo.");
      }
    });
  }

  return (
    <article className={cn(surfaceVariants({ tone: "card", padding: "md" }), "space-y-4")}>
      <div className="flex items-start gap-3">
        <IconBadge icon={category.icon} tone={category.tone} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold leading-snug">{debt.entry.description}</h2>
          <p className="text-sm text-muted-foreground">
            Parcela {debt.paid} de {debt.total} · {formatBRL(debt.parcelCents)} por mês
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div
          role="progressbar"
          aria-label={`Parcelas pagas de ${debt.entry.description}`}
          aria-valuemin={0}
          aria-valuemax={debt.total}
          aria-valuenow={debt.paid}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-sm">
          {pluralize(debt.remainingCount, "parcela restante", "parcelas restantes")} ·{" "}
          <span className="font-semibold">{formatBRL(debt.remainingCents)}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Termina em {monthLabel(debt.lastMonth)}
          {debt.nextMonth ? ` · próxima em ${monthLabel(debt.nextMonth)}` : ""}
        </p>
        {overdue && debt.nextMonth ? (
          <p className="text-sm font-medium text-destructive">
            A parcela de {monthLabel(debt.nextMonth)} ainda não foi registrada.
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" className="flex-1" disabled={pending || !debt.nextMonth} onClick={markPaid}>
          Registrar parcela paga
        </Button>
        <Link href={`/financeiro/${debt.entry.id}`} className={buttonVariants({ variant: "outline" })}>
          Editar
        </Link>
      </div>
    </article>
  );
}
