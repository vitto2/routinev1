import { z } from "zod";
import { EXPENSE_CATEGORY_KEYS, INCOME_CATEGORY_KEYS } from "@/lib/finance/catalog";

const PAYMENT_VALUES = ["pix", "credit", "debit", "cash", "boleto", "transfer", "other"] as const;

/** AAAA-MM-DD que existe de verdade (31/02 não passa). */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Um lançamento: entrada ou saída. Regras cruzadas (categoria do tipo, parcelado só em saída,
 * parcelado e fixo não se combinam, parcela atual dentro do total) ficam no superRefine.
 */
export const financeEntrySchema = z
  .object({
    kind: z.enum(["income", "expense"]),
    description: z.string().trim().min(1, "Informe a descrição").max(120, "Use até 120 caracteres"),
    amount_cents: z
      .number()
      .int("Valor inválido")
      .min(1, "Informe um valor maior que zero")
      .max(1_000_000_000, "Valor alto demais"),
    category: z.string().min(1, "Escolha a categoria"),
    payment_method: z.enum(PAYMENT_VALUES),
    occurred_on: z.string().refine(isRealDate, "Escolha uma data válida"),
    recurring: z.boolean().default(false),
    installments_total: z
      .number()
      .int()
      .min(2, "Use de 2 a 48 parcelas")
      .max(48, "Use de 2 a 48 parcelas")
      .nullable()
      .optional(),
    installment_current: z.number().int().min(1, "A parcela atual vai de 1 até o total").nullable().optional(),
    note: z.string().trim().max(500, "Use até 500 caracteres").nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const categories = data.kind === "income" ? INCOME_CATEGORY_KEYS : EXPENSE_CATEGORY_KEYS;
    if (!categories.includes(data.category)) {
      ctx.addIssue({ code: "custom", path: ["category"], message: "Escolha uma categoria da lista" });
    }
    if (data.installments_total != null) {
      if (data.kind !== "expense") {
        ctx.addIssue({ code: "custom", path: ["installments_total"], message: "Parcelado vale só para saídas" });
      }
      if (data.recurring) {
        ctx.addIssue({
          code: "custom",
          path: ["recurring"],
          message: "Um lançamento é parcelado ou fixo, não os dois",
        });
      }
      if (data.installment_current == null || data.installment_current > data.installments_total) {
        ctx.addIssue({
          code: "custom",
          path: ["installment_current"],
          message: "A parcela atual vai de 1 até o total",
        });
      }
    }
  });

export type FinanceEntryInput = z.input<typeof financeEntrySchema>;
export type FinanceEntryData = z.output<typeof financeEntrySchema>;
