import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyPendingItems, type InventoryItemView } from "@/lib/inventory/merge";
import { upsertEntry, type PendingEntry, type PendingInput, type PendingMap } from "@/lib/offline/queue";

const INVENTORY = "inv-1";

const server: InventoryItemView[] = [
  { id: "10", code: "AAA111", format: "CODE_128", scanned_at: "2026-12-08T10:00:00.000+00:00" },
  { id: "11", code: "BBB222", format: "CODE_128", scanned_at: "2026-12-08T09:00:00.000+00:00" },
];

const read = (code: string, scannedAt: string): PendingInput => ({
  kind: "inventory-item",
  inventoryId: INVENTORY,
  code,
  format: "CODE_128",
  scannedAt,
  present: true,
});

const removal = (code: string): PendingInput => ({
  kind: "inventory-item",
  inventoryId: INVENTORY,
  code,
  format: "CODE_128",
  scannedAt: "2026-12-08T09:00:00.000+00:00",
  present: false,
});

function pendingOf(...inputs: PendingInput[]): PendingEntry[] {
  let map: PendingMap = {};
  inputs.forEach((input, i) => {
    map = upsertEntry(map, input, i + 1);
  });
  return Object.values(map);
}

describe("lista do inventário com a fila pendente", () => {
  it("sem pendências, a lista é a do servidor", () => {
    assert.deepEqual(applyPendingItems(server, []), server);
  });

  it("código lido sem internet entra na lista, na frente por ser o mais recente", () => {
    const merged = applyPendingItems(server, pendingOf(read("CCC333", "2026-12-08T11:00:00.000Z")));
    assert.deepEqual(
      merged.map((item) => item.code),
      ["CCC333", "AAA111", "BBB222"],
    );
    assert.equal(merged[0].id, "local-CCC333");
  });

  it("remoção pendente tira o código da lista e mantém os outros", () => {
    const merged = applyPendingItems(server, pendingOf(removal("AAA111")));
    assert.deepEqual(
      merged.map((item) => item.code),
      ["BBB222"],
    );
  });

  it("código já confirmado pelo servidor não aparece duas vezes", () => {
    const merged = applyPendingItems(server, pendingOf(read("AAA111", "2026-12-08T10:00:00.000Z")));
    assert.equal(merged.filter((item) => item.code === "AAA111").length, 1);
    assert.equal(merged.find((item) => item.code === "AAA111")?.id, "10");
  });

  it("pendências de hábitos e tarefas não mexem na lista do inventário", () => {
    const habit: PendingInput = { kind: "habit-completion", habitId: "h1", date: "2026-12-08", completed: true };
    const merged = applyPendingItems(server, pendingOf(habit));
    assert.deepEqual(merged, server);
  });

  it("a lista continua do mais recente ao mais antigo, pela hora da leitura", () => {
    const merged = applyPendingItems(server, pendingOf(read("CCC333", "2026-12-08T09:30:00.000Z")));
    assert.deepEqual(
      merged.map((item) => item.code),
      ["AAA111", "CCC333", "BBB222"],
    );
  });
});
