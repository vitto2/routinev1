import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deleteInventorySchema,
  inventoryItemSchema,
  renameInventorySchema,
  statusChangeSchema,
} from "@/lib/validation/inventory";

const valid = {
  inventoryId: "6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
  code: "  CT60-L0N-BRC210E  ",
  format: "CODE_128",
  scannedAt: "2026-12-08T10:30:00.123456+00:00",
  present: true,
};

describe("validação de código do inventário", () => {
  it("aceita o formato de data do banco e do navegador, e tira espaços do código", () => {
    assert.equal(inventoryItemSchema.parse(valid).code, "CT60-L0N-BRC210E");
    assert.equal(inventoryItemSchema.safeParse({ ...valid, scannedAt: "2026-12-08T10:30:00.000Z" }).success, true);
  });

  it("recusa id que não é uuid, código vazio e data sem fuso", () => {
    assert.equal(inventoryItemSchema.safeParse({ ...valid, inventoryId: "abc" }).success, false);
    assert.equal(inventoryItemSchema.safeParse({ ...valid, code: "   " }).success, false);
    assert.equal(inventoryItemSchema.safeParse({ ...valid, scannedAt: "2026-12-08 10:30" }).success, false);
  });

  it("aceita gravar e tirar (present verdadeiro ou falso), e nada além de booleano", () => {
    assert.equal(inventoryItemSchema.safeParse({ ...valid, present: false }).success, true);
    assert.equal(inventoryItemSchema.safeParse({ ...valid, present: "sim" }).success, false);
  });
});

describe("validação de mudança de estado", () => {
  it("aceita só os três estados", () => {
    for (const to of ["open", "paused", "closed"]) {
      assert.equal(statusChangeSchema.safeParse({ inventoryId: valid.inventoryId, to }).success, true);
    }
    assert.equal(statusChangeSchema.safeParse({ inventoryId: valid.inventoryId, to: "arquivado" }).success, false);
  });
});

describe("validação de renomear e apagar inventário", () => {
  it("renomear: tira espaços do nome e recusa nome vazio ou com mais de 120 caracteres", () => {
    assert.equal(
      renameInventorySchema.parse({ inventoryId: valid.inventoryId, name: "  Loja Centro  " }).name,
      "Loja Centro",
    );
    assert.equal(renameInventorySchema.safeParse({ inventoryId: valid.inventoryId, name: "   " }).success, false);
    assert.equal(
      renameInventorySchema.safeParse({ inventoryId: valid.inventoryId, name: "x".repeat(121) }).success,
      false,
    );
    assert.equal(renameInventorySchema.safeParse({ inventoryId: "abc", name: "Loja" }).success, false);
  });

  it("apagar: aceita a contagem exportada, inclusive zero, e recusa contagem negativa ou fracionária", () => {
    assert.equal(deleteInventorySchema.safeParse({ inventoryId: valid.inventoryId, expectedCount: 0 }).success, true);
    assert.equal(deleteInventorySchema.safeParse({ inventoryId: valid.inventoryId, expectedCount: 110 }).success, true);
    assert.equal(deleteInventorySchema.safeParse({ inventoryId: valid.inventoryId, expectedCount: -1 }).success, false);
    assert.equal(deleteInventorySchema.safeParse({ inventoryId: valid.inventoryId, expectedCount: 1.5 }).success, false);
    assert.equal(deleteInventorySchema.safeParse({ inventoryId: "abc", expectedCount: 0 }).success, false);
  });
});
