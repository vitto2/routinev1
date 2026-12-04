import { normalizeText } from "@/lib/bank/normalize";
import { diffInDays } from "@/lib/dates";
import type { FinanceKind } from "@/types/database.types";

export type EntryLite = {
  id: string;
  kind: FinanceKind;
  amount_cents: number;
  occurred_on: string;
  description: string;
};

export type TxLite = { kind: FinanceKind; amount_cents: number; occurred_on: string };

/**
 * Lançamento que pode ser esta mesma transação: mesmo sentido e valor, com data a até `windowDays` dias.
 * Pega o mais próximo em data. Não decide sozinho: a revisão mostra e o usuário confirma o vínculo.
 */
export function findDuplicateCandidate(tx: TxLite, entries: EntryLite[], windowDays = 3): EntryLite | null {
  let best: { entry: EntryLite; gap: number } | null = null;
  for (const entry of entries) {
    if (entry.kind !== tx.kind || entry.amount_cents !== tx.amount_cents) continue;
    const gap = Math.abs(diffInDays(entry.occurred_on, tx.occurred_on));
    if (gap > windowDays) continue;
    if (!best || gap < best.gap) best = { entry, gap };
  }
  return best ? best.entry : null;
}

/** A descrição contém o texto de alguma regra do usuário? Compara o texto normalizado. */
export function matchesAnyRule(description: string, rules: string[]): boolean {
  const text = normalizeText(description);
  return rules.some((rule) => {
    const needle = normalizeText(rule);
    return needle.length >= 2 && text.includes(needle);
  });
}
