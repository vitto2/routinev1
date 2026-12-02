"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { payBill, undoBillPayment } from "@/lib/actions/bills";
import { monthLabel } from "@/lib/dates";
import { PAYMENT_METHODS } from "@/lib/finance/catalog";
import { formatBRL, parseBRL } from "@/lib/format";
import type { FinancePaymentMethod } from "@/types/database.types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";

type Props = {
  billId: string;
  period: string;
  description: string;
  amountCents: number;
  paymentMethod: FinancePaymentMethod;
  today: string;
};

/** "Pagar": abre o diálogo com valor, data e forma já preenchidos. Ao confirmar, a conta vira saída. */
export function PayBillButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Pagar
      </Button>
      {open ? <PayBillDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function toInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function PayBillDialog({
  billId,
  period,
  description,
  amountCents,
  paymentMethod,
  today,
  onClose,
}: Props & { onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [amountText, setAmountText] = useState(toInputValue(amountCents));
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<FinancePaymentMethod>(paymentMethod);
  const [error, setError] = useState<string | null>(null);

  function undo(entryId: string) {
    undoBillPayment(entryId)
      .then(() => {
        toast.success("Pagamento desfeito: a conta voltou a ficar pendente");
        router.refresh();
      })
      .catch(() => toast.error("Não foi possível desfazer. Tente de novo."));
  }

  function confirm() {
    const cents = parseBRL(amountText);
    if (!cents) {
      setError("Informe um valor maior que zero");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const { entryId } = await payBill(billId, period, { paid_on: paidOn, amount_cents: cents, payment_method: method });
        onClose();
        toast.success(`Conta paga: ${description} (${formatBRL(cents)})`, {
          duration: 7000,
          action: { label: "Desfazer", onClick: () => undo(entryId) },
        });
        router.refresh();
      } catch {
        toast.error("Não foi possível registrar o pagamento. Confira a conexão e tente de novo.");
      }
    });
  }

  return (
    <Dialog open onOpenChange={(value) => !value && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pagar conta</DialogTitle>
          <DialogDescription>
            {description}, referente a {monthLabel(period)}. O pagamento vira uma saída no Financeiro.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field id={`pay-amount-${billId}`} label="Valor pago" required error={error ?? undefined}>
            {(props) => (
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold text-muted-foreground" aria-hidden>
                  R$
                </span>
                <Input
                  {...props}
                  inputMode="decimal"
                  autoComplete="off"
                  value={amountText}
                  onChange={(event) => setAmountText(event.target.value)}
                />
              </div>
            )}
          </Field>

          <Field id={`pay-date-${billId}`} label="Data do pagamento" required>
            {(props) => <Input {...props} type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />}
          </Field>

          <Field id={`pay-method-${billId}`} label="Forma de pagamento" required>
            {() => (
              <div role="group" aria-label="Forma de pagamento" className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((item) => (
                  <Chip key={item.key} active={method === item.key} onClick={() => setMethod(item.key)} className="gap-2 pl-1.5">
                    <IconBadge icon={item.icon} tone={item.tone} size="sm" />
                    {item.label}
                  </Chip>
                ))}
              </div>
            )}
          </Field>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" onClick={confirm} disabled={pending}>
            {pending ? "Registrando..." : "Confirmar pagamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
