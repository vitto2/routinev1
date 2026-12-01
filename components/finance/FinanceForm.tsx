"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Minus, Plus } from "lucide-react";
import { createFinanceEntry, updateFinanceEntry } from "@/lib/actions/finance";
import { categoriesFor, PAYMENT_METHODS } from "@/lib/finance/catalog";
import { installmentValues } from "@/lib/finance/installments";
import { formatBRL, parseBRL } from "@/lib/format";
import { financeEntrySchema, type FinanceEntryInput } from "@/lib/validation/finance";
import type { Database, FinanceKind } from "@/types/database.types";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/form-field";
import { IconBadge } from "@/components/ui/icon-badge";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { surfaceVariants } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

type Entry = Database["public"]["Tables"]["finance_entries"]["Row"];

/** 4800 centavos -> "48,00", para preencher o campo de valor ao editar. */
function toInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/**
 * Lançamento de entrada ou saída. Saída pode ser parcelada (dívida: total, N e parcela atual)
 * ou fixa mensal. Regras em docs/PLANO_FINANCEIRO.md.
 */
export function FinanceForm({
  entry,
  today,
  defaultKind,
}: {
  entry?: Entry;
  today: string;
  defaultKind: FinanceKind;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [kind, setKind] = useState<FinanceKind>(entry?.kind ?? defaultKind);
  const [amountText, setAmountText] = useState(entry ? toInputValue(entry.amount_cents) : "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [category, setCategory] = useState(entry?.category ?? "");
  const [payment, setPayment] = useState(entry?.payment_method ?? "");
  const [date, setDate] = useState(entry?.occurred_on ?? today);
  const [parcelado, setParcelado] = useState(entry?.installments_total != null);
  const [total, setTotal] = useState(entry?.installments_total ?? 10);
  const [current, setCurrent] = useState(entry?.installment_current ?? 1);
  const [recurring, setRecurring] = useState(entry?.recurring ?? false);
  const [note, setNote] = useState(entry?.note ?? "");

  const amountCents = parseBRL(amountText);
  const isExpense = kind === "expense";
  const remaining = Math.max(0, total - current);
  const parcelCents = parcelado && amountCents ? installmentValues(amountCents, total)[0] : null;

  function changeKind(next: FinanceKind) {
    setKind(next);
    if (next === "income") setParcelado(false);
    if (!categoriesFor(next).some((c) => c.key === category)) setCategory("");
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const input: FinanceEntryInput = {
      kind,
      description,
      amount_cents: amountCents ?? 0,
      category,
      payment_method: payment as FinanceEntryInput["payment_method"],
      occurred_on: date,
      recurring: parcelado ? false : recurring,
      installments_total: parcelado ? total : null,
      installment_current: parcelado ? current : null,
      note: note.trim() ? note.trim() : null,
    };

    const result = financeEntrySchema.safeParse(input);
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
        if (entry) {
          await updateFinanceEntry(entry.id, input);
          toast.success("Lançamento atualizado");
        } else {
          await createFinanceEntry(input);
          toast.success("Lançamento salvo");
        }
        router.push("/financeiro");
        router.refresh();
      } catch {
        toast.error("Não foi possível salvar. Confira a conexão e tente de novo.");
      }
    });
  }

  const preview = !amountCents
    ? "Informe o valor total para ver o valor de cada parcela."
    : remaining === 0
      ? "Compra quitada: todas as parcelas já aconteceram."
      : `${formatBRL(parcelCents ?? 0)} por mês · ${remaining} ${remaining === 1 ? "parcela a vencer" : "parcelas a vencer"}`;

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
      <Segmented<FinanceKind>
        label="Tipo de lançamento"
        value={kind}
        onChange={changeKind}
        columns={2}
        options={[
          { value: "expense", label: "Saída", icon: ArrowDownLeft },
          { value: "income", label: "Entrada", icon: ArrowUpRight },
        ]}
      />

      <section className={cn(surfaceVariants({ tone: "card", padding: "md" }), "space-y-2")}>
        <Field id="finance-amount" label={parcelado ? "Valor total da compra" : "Valor"} required error={errors.amount_cents}>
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
      </section>

      <Field id="finance-description" label="Descrição" required error={errors.description}>
        {(props) => (
          <Input
            {...props}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={isExpense ? "Ex.: Mercado, gasolina, notebook" : "Ex.: Salário de março"}
            maxLength={120}
            autoComplete="off"
          />
        )}
      </Field>

      <Field id="finance-category" label="Categoria" required error={errors.category}>
        {() => (
          <div role="group" aria-label="Categoria" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categoriesFor(kind).map((item) => (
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

      <Field id="finance-payment" label="Forma de pagamento" required error={errors.payment_method}>
        {() => (
          <div role="group" aria-label="Forma de pagamento" className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((item) => (
              <Chip
                key={item.key}
                active={payment === item.key}
                onClick={() => setPayment(item.key)}
                className="gap-2 pl-1.5"
              >
                <IconBadge icon={item.icon} tone={item.tone} size="sm" />
                {item.label}
              </Chip>
            ))}
          </div>
        )}
      </Field>

      <Field id="finance-date" label="Data" required error={errors.occurred_on}>
        {(props) => <Input {...props} type="date" value={date} onChange={(event) => setDate(event.target.value)} />}
      </Field>

      <section className={cn(surfaceVariants({ tone: "card", padding: "md" }), "space-y-5")}>
        {isExpense ? (
          <div className="space-y-4">
            <ToggleRow
              id="finance-parcelado"
              title="Compra parcelada (dívida)"
              description="Use quando a compra foi dividida em parcelas."
              checked={parcelado}
              onCheckedChange={(value) => {
                setParcelado(value);
                if (value) setRecurring(false);
              }}
            />
            {parcelado ? (
              <div className="space-y-3">
                <Stepper
                  label="Em quantas vezes"
                  valueText={`${total} vezes`}
                  value={total}
                  min={2}
                  max={48}
                  onChange={(value) => {
                    setTotal(value);
                    setCurrent((c) => Math.min(c, value));
                  }}
                />
                <Stepper
                  label="Parcela atual"
                  valueText={`${current} de ${total}`}
                  value={current}
                  min={1}
                  max={total}
                  onChange={setCurrent}
                />
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  {preview}
                </p>
                <p className="text-xs text-muted-foreground">
                  A parcela atual é a última que já aconteceu. As anteriores também contam como feitas.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {!parcelado ? (
          <ToggleRow
            id="finance-recurring"
            title="Repete todo mês"
            description="Salário, aluguel ou assinatura: conta em todo mês."
            checked={recurring}
            onCheckedChange={setRecurring}
          />
        ) : null}
      </section>

      <Field id="finance-note" label="Observação" optionalHint error={errors.note}>
        {(props) => (
          <Textarea
            {...props}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            placeholder="Ex.: pago no cartão da família"
          />
        )}
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Salvando..." : entry ? "Salvar alterações" : "Salvar lançamento"}
      </Button>
    </form>
  );
}

function ToggleRow({
  id,
  title,
  description,
  checked,
  onCheckedChange,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p id={`${id}-label`} className="font-medium">
          {title}
        </p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} aria-labelledby={`${id}-label`} />
    </div>
  );
}

function Stepper({
  label,
  valueText,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className={cn(surfaceVariants({ tone: "inset", padding: "md" }), "flex flex-col gap-3")}>
      <p className="font-medium">{label}</p>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={`Diminuir: ${label.toLowerCase()}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="flex size-10 items-center justify-center rounded-full border border-input bg-card/80 transition-transform duration-150 active:scale-90 disabled:opacity-40"
        >
          <Minus className="size-4" aria-hidden />
        </button>
        <span className="flex-1 text-center font-semibold">{valueText}</span>
        <button
          type="button"
          aria-label={`Aumentar: ${label.toLowerCase()}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="flex size-10 items-center justify-center rounded-full border border-input bg-card/80 transition-transform duration-150 active:scale-90 disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
