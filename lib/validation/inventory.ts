import { z } from "zod";

/** Nome do inventário: o padrão é gerado na tela ("Inventário 08/12 10:30"), mas pode ser qualquer texto curto. */
export const inventoryNameSchema = z
  .string()
  .trim()
  .min(1, "Informe um nome")
  .max(120, "Use até 120 caracteres");

/** Um código lido. Código e formato vêm do leitor, então o limite é de segurança, não de regra de negócio. */
export const scannedItemSchema = z.object({
  inventoryId: z.string().uuid(),
  code: z.string().trim().min(1).max(500),
  format: z.string().trim().min(1).max(40),
});

export type ScannedItemInput = z.input<typeof scannedItemSchema>;

export const removeItemSchema = z.object({
  inventoryId: z.string().uuid(),
  code: z.string().trim().min(1).max(500),
});
