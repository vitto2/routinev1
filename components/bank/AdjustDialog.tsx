"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { categoriesFor, PAYMENT_METHODS } from "@/lib/finance/catalog";
import type { FinanceKind, FinancePaymentMethod } from "@/types/database.types";

/** "Ajustar": troca categoria e forma de pagamento antes de lançar. A sugestão vem preenchida. */
export function AdjustDialog({
  id,
  description,
  kind,
  category,
  paymentMethod,
  pending,
  onClose,
  onConfirm,
}: {
  id: string;
  description: string;
  kind: FinanceKind;
  category: string;
  paymentMethod: FinancePaymentMethod;
  pending: boolean;
  onClose: () => void;
  onConfirm: (category: string, paymentMethod: FinancePaymentMethod) => void;
}) {
  const [picked, setPicked] = useState(category);
  const [method, setMethod] = useState<FinancePaymentMethod>(paymentMethod);
  const categories = categoriesFor(kind);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajustar antes de lançar</DialogTitle>
          <DialogDescription>{description}. O lançamento vai para o Financeiro com estes dados.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field id={`bank-${id}-category`} label="Categoria" required>
            {() => (
              <div role="group" aria-label="Categoria" className="flex flex-wrap gap-2">
                {categories.map((item) => (
                  <Chip key={item.key} active={picked === item.key} onClick={() => setPicked(item.key)} className="gap-2 pl-1.5">
                    <IconBadge icon={item.icon} tone={item.tone} size="sm" />
                    {item.label}
                  </Chip>
                ))}
              </div>
            )}
          </Field>

          <Field id={`bank-${id}-method`} label="Forma de pagamento" required>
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
          <Button type="button" onClick={() => onConfirm(picked, method)} disabled={pending}>
            {pending ? "Lançando..." : "Lançar no Financeiro"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
