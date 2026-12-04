import { z } from "zod";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYMENT_VALUES = ["pix", "credit", "debit", "cash", "boleto", "transfer", "other"] as const;

/** ID da conexão no Pluggy (UUID), colado pelo usuário. */
export const bankItemSchema = z.object({
  itemId: z.string().trim().regex(UUID, "Cole o ID completo da conexão (formato UUID)"),
});

/** Revisão: categoria e forma de pagamento escolhidas. A validação da categoria por tipo fica na action. */
export const confirmBankSchema = z.object({
  category: z.string().min(1, "Escolha a categoria"),
  payment_method: z.enum(PAYMENT_VALUES),
});
