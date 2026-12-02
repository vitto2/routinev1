"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Repeat } from "lucide-react";
import { createBill, updateBill } from "@/lib/actions/bills";
import { categoriesFor, PAYMENT_METHODS } from "@/lib/finance/catalog";
import type { BillRow } from "@/lib/finance/bills";
import { formatBRL, parseBRL } from "@/lib/format";
import { billSchema, type BillInput } from "@/lib/validation/bills";
import type { BillKind, FinancePaymentMethod } from "@/types/database.types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { surfaceVariants } from "@/components/ui/surface";
import { Stepper } from "@/components/finance/Stepper";
import { cn } from "@/lib/utils";

/** 4800 centavos -> "48,00". */
function toInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Nova conta ou edição. Conta mensal pede o dia e o mês de início; avulsa pede a data do vencimento. */
export function BillForm({ bill, today, currentMonth }: { bill?: BillRow; today: string; currentMonth: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [kind, setKind] = useState<BillKind>(bill?.kind ?? "monthly");
  const [description, setDescription] = useState(bill?.description ?? "");
  const [amountText, setAmountText] = useState(bill ? toInputValue(bill.amount_cents) : "");
  const [category, setCategory] = useState(bill?.category ?? "");
  const [payment, setPayment] = useState<FinancePaymentMethod | "">(bill?.payment_method ?? "");
  const [dueDay, setDueDay] = useState(bill?.due_day ?? 10);
  const [startMonth, setStartMonth] = useState(bill?.start_month ?? currentMonth);
  const [dueOn, setDueOn] = useState(bill?.due_on ?? today);
  const [note, setNote] = useState(bill?.note ?? "");

  const amountCents = parseBRL(amountText);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const input: BillInput = {
      kind,
      description,
      amount_cents: amountCents ?? 0,
      category,
      payment_method: payment as BillInput["payment_method"],
      due_day: kind === "monthly" ? dueDay : null,
      start_month: kind === "monthly" ? startMonth : null,
      due_on: kind === "once" ? dueOn : null,
      note: note.trim() ? note.trim() : null,
    };

    const result = billSchema.safeParse(input);
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !next[key]) next[key] = issue.message;
      }
      if (!payment) next.payment_method = "Escolha a forma de pagamento";
      setErrors(next);
      toast.error("Revise os campos destacados");
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }

    setErrors({});
    startTransition(async () => {
      try {
        if (bill) {
          await updateBill(bill.id, input);
          toast.success("Conta atualizada");
        } else {
          await createBill(input);
          toast.success("Conta cadastrada");
        }
        router.push("/financeiro/contas");
        router.refresh();
      } catch {
        toast.error("Não foi possível salvar a conta. Confira a conexão e tente de novo.");
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
      <Segmented<BillKind>
        label="Tipo de conta"
        value={kind}
        onChange={setKind}
        columns={2}
        options={[
          { value: "monthly", label: "Todo mês", icon: Repeat },
          { value: "once", label: "Uma vez", icon: CalendarDays },
        ]}
      />

      <Field id="bill-description" label="Nome da conta" required error={errors.description}>
        {(props) => (
          <Input
            {...props}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex.: Conta de luz, internet, IPVA"
            maxLength={120}
            autoComplete="off"
          />
        )}
      </Field>

      <section className={cn(surfaceVariants({ tone: "card", padding: "md" }), "space-y-2")}>
        <Field id="bill-amount" label="Valor previsto" required error={errors.amount_cents}>
          {(props) => (
            <div className="flex items-center gap-3">
              <span className="text-2xl font-semibold text-muted-foreground" aria-hidden>
                R$
              </span>
              <input
                {...props}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                onBlur={() => amountCents && setAmountText(toInputValue(amountCents))}
                className="h-14 min-w-0 flex-1 bg-transparent text-3xl font-bold outline-none placeholder:text-muted-foreground/50"
              />
            </div>
          )}
        </Field>
        {amountCents ? (
          <p className="text-sm text-muted-foreground">Previsto: {formatBRL(amountCents)} por vencimento.</p>
        ) : null}
      </section>

      {kind === "monthly" ? (
        <div className="space-y-3">
          <Stepper
            label="Dia do vencimento"
            valueText={`Dia ${dueDay}`}
            value={dueDay}
            min={1}
            max={31}
            onChange={setDueDay}
          />
          <Field id="bill-start" label="Começa em" required error={errors.start_month}>
            {(props) => (
              <Input {...props} type="month" value={startMonth} onChange={(event) => setStartMonth(event.target.value)} />
            )}
          </Field>
          <p className="text-xs text-muted-foreground">
            A conta aparece em todo mês a partir desse mês. Dia 31 em fevereiro vence no último dia do mês.
          </p>
        </div>
      ) : (
        <Field id="bill-due" label="Vencimento" required error={errors.due_on}>
          {(props) => <Input {...props} type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} />}
        </Field>
      )}

      <Field id="bill-category" label="Categoria" required error={errors.category}>
        {() => (
          <div role="group" aria-label="Categoria" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categoriesFor("expense").map((item) => (
              <Chip
                key={item.key}
                active={category === item.key}
                onClick={() => setCategory(item.key)}
                className="h-auto min-h-10 justify-start gap-2 py-1 pl-1.5 pr-3"
              >
                <IconBadge icon={item.icon} tone={item.tone} size="sm" />
                <span className="truncate">{item.label}</span>
              </Chip>
            ))}
          </div>
        )}
      </Field>

      <Field id="bill-payment" label="Forma de pagamento padrão" required error={errors.payment_method}>
        {() => (
          <div role="group" aria-label="Forma de pagamento padrão" className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((item) => (
              <Chip key={item.key} active={payment === item.key} onClick={() => setPayment(item.key)} className="gap-2 pl-1.5">
                <IconBadge icon={item.icon} tone={item.tone} size="sm" />
                {item.label}
              </Chip>
            ))}
          </div>
        )}
      </Field>

      <Field id="bill-note" label="Observação" optionalHint error={errors.note}>
        {(props) => (
          <textarea
            {...props}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Ex.: débito automático no cartão"
            className="min-h-24 w-full rounded-xl border border-input bg-card/75 px-3.5 py-3 text-base backdrop-blur-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        )}
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Salvando..." : bill ? "Salvar alterações" : "Cadastrar conta"}
      </Button>
    </form>
  );
}
