import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inventoryItemSchema, statusChangeSchema } from "@/lib/validation/inventory";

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
