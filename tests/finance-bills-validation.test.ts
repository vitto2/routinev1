import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billPaymentSchema, billSchema } from "@/lib/validation/bills";

const monthly = {
  kind: "monthly",
  description: "Conta de luz",
  amount_cents: 18000,
  category: "bills",
  payment_method: "pix",
  due_day: 10,
  start_month: "2026-06",
};

function issuesAt(input: object, field: string): boolean {
  const result = billSchema.safeParse(input);
  return !result.success && result.error.issues.some((issue) => issue.path[0] === field);
}

describe("validação de conta", () => {
  it("aceita conta mensal e conta avulsa", () => {
    assert.equal(billSchema.safeParse(monthly).success, true);
    assert.equal(
      billSchema.safeParse({ kind: "once", description: "IPVA", amount_cents: 125000, category: "other", payment_method: "boleto", due_on: "2026-11-27" }).success,
      true,
    );
  });

  it("mensal exige dia do vencimento e mês de início", () => {
    assert.equal(issuesAt({ ...monthly, due_day: null }, "due_day"), true);
    assert.equal(issuesAt({ ...monthly, start_month: null }, "start_month"), true);
  });

  it("avulsa exige a data de vencimento", () => {
    assert.equal(issuesAt({ kind: "once", description: "IPVA", amount_cents: 125000, category: "other", payment_method: "boleto" }, "due_on"), true);
  });

  it("recusa categoria de entrada, valor zero, dia fora de 1 a 31 e mês inválido", () => {
    assert.equal(issuesAt({ ...monthly, category: "salary" }, "category"), true);
    assert.equal(issuesAt({ ...monthly, amount_cents: 0 }, "amount_cents"), true);
    assert.equal(issuesAt({ ...monthly, due_day: 32 }, "due_day"), true);
    assert.equal(issuesAt({ ...monthly, start_month: "2026-13" }, "start_month"), true);
  });
});

describe("validação de pagamento", () => {
  it("aceita pagamento com data real e valor positivo", () => {
    assert.equal(billPaymentSchema.safeParse({ paid_on: "2026-12-02", amount_cents: 17650, payment_method: "pix" }).success, true);
  });

  it("recusa data inexistente e valor zero", () => {
    assert.equal(billPaymentSchema.safeParse({ paid_on: "2026-02-30", amount_cents: 17650, payment_method: "pix" }).success, false);
    assert.equal(billPaymentSchema.safeParse({ paid_on: "2026-12-02", amount_cents: 0, payment_method: "pix" }).success, false);
  });
});
