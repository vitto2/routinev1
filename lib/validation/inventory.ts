import { z } from "zod";

/** Nome do inventário: o padrão é gerado na tela ("Inventário 08/12 10:30"), mas pode ser qualquer texto curto. */
export const inventoryNameSchema = z
  .string()
  .trim()
  .min(1, "Informe um nome")
  .max(120, "Use até 120 caracteres");

/**
 * Um código lido ou digitado, com a ordem de gravar (present) ou tirar (!present).
 * Código e formato vêm do leitor ou da digitação: o limite é de segurança, não de regra de negócio.
 */
export const inventoryItemSchema = z.object({
  inventoryId: z.string().uuid(),
  code: z.string().trim().min(1).max(500),
  format: z.string().trim().min(1).max(40),
  scannedAt: z.iso.datetime({ offset: true }),
  present: z.boolean(),
});

export type InventoryItemInput = z.input<typeof inventoryItemSchema>;

export const inventoryStatusSchema = z.enum(["open", "paused", "closed"]);

export const statusChangeSchema = z.object({
  inventoryId: z.string().uuid(),
  to: inventoryStatusSchema,
});

/** Troca de nome: o id do inventário e o nome novo (mesma regra da criação). */
export const renameInventorySchema = z.object({
  inventoryId: z.string().uuid(),
  name: inventoryNameSchema,
});

/** Apagar: a quantidade de códigos que a pessoa exportou. O servidor só apaga se for essa a quantidade. */
export const deleteInventorySchema = z.object({
  inventoryId: z.string().uuid(),
  expectedCount: z.number().int().min(0).max(1_000_000),
});
