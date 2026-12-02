"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Trash2 } from "lucide-react";
import { archiveBill, deleteBill } from "@/lib/actions/bills";
import type { BillRow } from "@/lib/finance/bills";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/** Encerrar (conta mensal) e excluir, sempre com confirmação. O histórico de saídas nunca é apagado. */
export function BillDangerActions({ bill }: { bill: BillRow }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [askArchive, setAskArchive] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  function run(action: () => Promise<void>, success: string, failure: string) {
    startTransition(async () => {
      try {
        await action();
        toast.success(success);
        router.push("/financeiro/contas");
        router.refresh();
      } catch {
        toast.error(failure);
      }
    });
  }

  return (
    <div className="space-y-2 border-t border-border/60 pt-6">
      {bill.kind === "monthly" && bill.active ? (
        <Button type="button" variant="outline" className="w-full" disabled={pending} onClick={() => setAskArchive(true)}>
          <Archive className="size-4" aria-hidden />
          Encerrar conta
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
        disabled={pending}
        onClick={() => setAskDelete(true)}
      >
        <Trash2 className="size-4" aria-hidden />
        Excluir conta
      </Button>

      <ConfirmDialog
        open={askArchive}
        onOpenChange={setAskArchive}
        title="Encerrar esta conta?"
        description="Ela deixa de aparecer nas pendências e na projeção. O histórico de pagamentos continua."
        confirmLabel="Encerrar"
        pending={pending}
        onConfirm={() => {
          setAskArchive(false);
          run(() => archiveBill(bill.id), "Conta encerrada", "Não foi possível encerrar a conta.");
        }}
      />
      <ConfirmDialog
        open={askDelete}
        onOpenChange={setAskDelete}
        title={`Excluir a conta "${bill.description}"?`}
        description="As saídas já registradas continuam no histórico do Financeiro. Essa ação não pode ser desfeita."
        confirmLabel="Excluir"
        destructive
        pending={pending}
        onConfirm={() => {
          setAskDelete(false);
          run(() => deleteBill(bill.id), "Conta excluída", "Não foi possível excluir a conta.");
        }}
      />
    </div>
  );
}
