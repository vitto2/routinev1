"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdjustDialog } from "@/components/bank/AdjustDialog";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { surfaceVariants } from "@/components/ui/surface";
import {
  ignoreBankTransaction,
  launchBankTransaction,
  linkBankTransaction,
  restoreBankTransaction,
  undoBankLaunch,
} from "@/lib/actions/bank";
import type { EntryLite } from "@/lib/bank/reconcile";
import { formatDisplayDate } from "@/lib/dates";
import { findCategory, findPayment } from "@/lib/finance/catalog";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Database, FinancePaymentMethod } from "@/types/database.types";

type Tx = Database["public"]["Tables"]["bank_transactions"]["Row"];

/** Uma transação para revisar: lançar com a sugestão, ajustar antes, ligar a um lançamento existente ou ignorar. */
export function ReviewRow({ tx, candidate }: { tx: Tx; candidate: EntryLite | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [adjusting, setAdjusting] = useState(false);
  const category = findCategory(tx.category);
  const payment = findPayment(tx.payment_method);
  const isIncome = tx.kind === "income";

  function launch(chosenCategory: string, chosenPayment: FinancePaymentMethod) {
    startTransition(async () => {
      const result = await settle(() =>
        launchBankTransaction(tx.id, { category: chosenCategory, payment_method: chosenPayment }),
      );
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setAdjusting(false);
      const entryId = result.entryId;
      toast.success(`Lançado no Financeiro: ${tx.description}`, {
        duration: 7000,
        action: { label: "Desfazer", onClick: () => undo(entryId) },
      });
      router.refresh();
    });
  }

  function undo(entryId: string) {
    startTransition(async () => {
      const result = await settle(() => undoBankLaunch(entryId));
      if (result.ok) toast.success("Lançamento desfeito: a transação voltou para revisar");
      else toast.error(result.message);
      router.refresh();
    });
  }

  function ignore(always: boolean) {
    startTransition(async () => {
      const result = await settle(() => ignoreBankTransaction(tx.id, always));
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      if (always) {
        toast.success("Regra criada: transações com essa descrição ficam ignoradas");
      } else {
        toast.success("Transação ignorada", { action: { label: "Desfazer", onClick: () => restore() } });
      }
      router.refresh();
    });
  }

  function restore() {
    startTransition(async () => {
      const result = await settle(() => restoreBankTransaction(tx.id));
      if (result.ok) toast.success("A transação voltou para revisar");
      else toast.error(result.message);
      router.refresh();
    });
  }

  function link() {
    if (!candidate) return;
    const targetId = candidate.id;
    startTransition(async () => {
      const result = await settle(() => linkBankTransaction(tx.id, targetId));
      if (result.ok) toast.success("Ligada ao lançamento que já existia");
      else toast.error(result.message);
      router.refresh();
    });
  }

  return (
    <li>
      <div className={cn(surfaceVariants({ tone: "card", padding: "row" }), "space-y-3")}>
        <div className="flex items-start gap-3">
          <IconBadge icon={category.icon} tone={category.tone} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{tx.description}</p>
            <p className="text-xs text-muted-foreground">
              {formatDisplayDate(tx.occurred_on)} · {tx.account_kind === "credit" ? "Cartão" : "Conta"} · {payment.label}
              {tx.installment_label ? ` · ${tx.installment_label}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">Sugestão: {category.label}</p>
          </div>
          <span className={cn("shrink-0 text-sm font-semibold tabular-nums", isIncome ? "text-success" : undefined)}>
            {isIncome ? "+" : "−"} {formatBRL(tx.amount_cents)}
          </span>
        </div>

        {candidate ? (
          <div
            className={cn(
              surfaceVariants({ tone: "inset", padding: "row" }),
              "flex flex-wrap items-center justify-between gap-2 text-sm",
            )}
          >
            <p className="min-w-0 text-muted-foreground">
              Pode já existir este lançamento: <span className="font-medium text-foreground">{candidate.description}</span> em{" "}
              {formatDisplayDate(candidate.occurred_on)}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={link} disabled={pending}>
              Vincular
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => launch(tx.category, tx.payment_method)} disabled={pending}>
            Lançar
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setAdjusting(true)} disabled={pending}>
            Ajustar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => ignore(false)} disabled={pending}>
            Ignorar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => ignore(true)}
            disabled={pending}
            title="Ignorar sempre as transações com esta descrição"
          >
            Sempre ignorar
          </Button>
        </div>
      </div>

      {adjusting ? (
        <AdjustDialog
          id={tx.id}
          description={tx.description}
          kind={tx.kind}
          category={tx.category}
          paymentMethod={tx.payment_method}
          pending={pending}
          onClose={() => setAdjusting(false)}
          onConfirm={launch}
        />
      ) : null}
    </li>
  );
}
