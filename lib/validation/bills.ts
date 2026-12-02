import { z } from "zod";
import { EXPENSE_CATEGORY_KEYS } from "@/lib/finance/catalog";
import { isRealDate } from "@/lib/validation/finance";

const PAYMENT_VALUES = ["pix", "credit", "debit", "cash", "boleto", "transfer", "other"] as const;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Uma conta: mensal (dia do vencimento e mês de início) ou avulsa (data do vencimento).
 * As regras entre campos ficam no superRefine. Regras em docs/PLANO_CONTAS.md.
 */
export const billSchema = z
  .object({
    kind: z.enum(["monthly", "once"]),
    description: z.string().trim().min(1, "Informe o nome da conta").max(120, "Use até 120 caracteres"),
    amount_cents: z
      .number()
      .int("Valor inválido")
      .min(1, "Informe um valor maior que zero")
      .max(1_000_000_000, "Valor alto demais"),
    category: z.string().min(1, "Escolha a categoria"),
    payment_method: z.enum(PAYMENT_VALUES),
    due_day: z.number().int().min(1, "Dia de 1 a 31").max(31, "Dia de 1 a 31").nullable().optional(),
    start_month: z.string().regex(MONTH, "Escolha o mês de início").nullable().optional(),
    due_on: z.string().refine(isRealDate, "Escolha uma data válida").nullable().optional(),
    note: z.string().trim().max(500, "Use até 500 caracteres").nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!EXPENSE_CATEGORY_KEYS.includes(data.category)) {
      ctx.addIssue({ code: "custom", path: ["category"], message: "Escolha uma categoria da lista" });
    }
    if (data.kind === "monthly") {
      if (data.due_day == null) {
        ctx.addIssue({ code: "custom", path: ["due_day"], message: "Escolha o dia do vencimento" });
      }
      if (!data.start_month) {
        ctx.addIssue({ code: "custom", path: ["start_month"], message: "Escolha o mês de início" });
      }
    } else if (!data.due_on) {
      ctx.addIssue({ code: "custom", path: ["due_on"], message: "Escolha a data de vencimento" });
    }
  });

export type BillInput = z.input<typeof billSchema>;
export type BillData = z.output<typeof billSchema>;

/** Pagamento de uma conta: quanto, quando e como foi pago. Vira uma saída no Financeiro. */
export const billPaymentSchema = z.object({
  paid_on: z.string().refine(isRealDate, "Escolha uma data válida"),
  amount_cents: z
    .number()
    .int("Valor inválido")
    .min(1, "Informe um valor maior que zero")
    .max(1_000_000_000, "Valor alto demais"),
  payment_method: z.enum(PAYMENT_VALUES),
});

export type BillPaymentInput = z.input<typeof billPaymentSchema>;
