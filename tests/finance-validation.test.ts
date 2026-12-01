import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { financeEntrySchema } from "@/lib/validation/finance";

const base = {
  kind: "expense",
  description: "Mercado",
  amount_cents: 12390,
  category: "food",
  payment_method: "pix",
  occurred_on: "2026-03-10",
};

function issuesAt(input: object, field: string): boolean {
  const result = financeEntrySchema.safeParse(input);
  return !result.success && result.error.issues.some((issue) => issue.path[0] === field);
}

describe("validação de lançamento financeiro", () => {
  it("aceita uma saída simples", () => {
    assert.equal(financeEntrySchema.safeParse(base).success, true);
  });

  it("aceita uma saída parcelada com parcela atual", () => {
    assert.equal(financeEntrySchema.safeParse({ ...base, installments_total: 10, installment_current: 4 }).success, true);
  });

  it("aceita uma entrada fixa mensal", () => {
    const salary = {
      kind: "income",
      description: "Salário",
      amount_cents: 500000,
      category: "salary",
      payment_method: "transfer",
      occurred_on: "2026-03-05",
      recurring: true,
    };
    assert.equal(financeEntrySchema.safeParse(salary).success, true);
  });

  it("recusa parcela atual maior que o total, apontando o campo certo", () => {
    assert.equal(issuesAt({ ...base, installments_total: 3, installment_current: 4 }, "installment_current"), true);
  });

  it("recusa parcelado e fixo ao mesmo tempo", () => {
    assert.equal(
      issuesAt({ ...base, installments_total: 3, installment_current: 1, recurring: true }, "recurring"),
      true,
    );
  });

  it("recusa entrada parcelada", () => {
    const income = { ...base, kind: "income", category: "salary", installments_total: 2, installment_current: 1 };
    assert.equal(issuesAt(income, "installments_total"), true);
  });

  it("recusa categoria que não é do tipo do lançamento", () => {
    assert.equal(issuesAt({ ...base, kind: "income", category: "food" }, "category"), true);
  });

  it("recusa valor zero", () => {
    assert.equal(issuesAt({ ...base, amount_cents: 0 }, "amount_cents"), true);
  });

  it("recusa data que não existe", () => {
    assert.equal(issuesAt({ ...base, occurred_on: "2026-02-30" }, "occurred_on"), true);
  });

  it("recusa parcelas fora da faixa de 2 a 48", () => {
    assert.equal(issuesAt({ ...base, installments_total: 1, installment_current: 1 }, "installments_total"), true);
    assert.equal(issuesAt({ ...base, installments_total: 49, installment_current: 1 }, "installments_total"), true);
  });
});
