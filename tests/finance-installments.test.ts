import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  installmentValues,
  isInstallment,
  lastParcelMonth,
  monthsBetween,
  nextDueMonth,
  remainingParcels,
} from "@/lib/finance/installments";

describe("parcelas", () => {
  it("a soma das parcelas é exatamente o total; a última leva os centavos do resto", () => {
    const values = installmentValues(100001, 10);
    assert.equal(values.length, 10);
    assert.equal(values[0], 10000);
    assert.equal(values[9], 10001);
    assert.equal(values.reduce((sum, value) => sum + value, 0), 100001);
  });

  it("parcelas iguais quando a divisão é exata", () => {
    assert.deepEqual(installmentValues(3000, 3), [1000, 1000, 1000]);
  });

  it("R$ 1.000,01 em 10x com parcela atual 4: faltam 6 parcelas e R$ 600,01", () => {
    const plan = { amount_cents: 100001, installments_total: 10, installment_current: 4, occurred_on: "2026-03-15" };
    assert.deepEqual(remainingParcels(plan), { count: 6, cents: 60001 });
  });

  it("a parcela k + 1 cai no mês da compra + k; a última cai no mês da compra + (N − 1)", () => {
    const plan = { amount_cents: 100000, installments_total: 10, installment_current: 4, occurred_on: "2026-03-15" };
    assert.equal(nextDueMonth(plan), "2026-07");
    assert.equal(lastParcelMonth(plan), "2026-12");
  });

  it("compra quitada não tem próximo vencimento", () => {
    const plan = { amount_cents: 1000, installments_total: 2, installment_current: 2, occurred_on: "2026-03-01" };
    assert.equal(nextDueMonth(plan), null);
    assert.deepEqual(remainingParcels(plan), { count: 0, cents: 0 });
  });

  it("a virada de ano não erra o mês", () => {
    assert.equal(monthsBetween("2026-11", "2027-02"), 3);
    const plan = { amount_cents: 2000, installments_total: 4, installment_current: 1, occurred_on: "2026-11-20" };
    assert.equal(nextDueMonth(plan), "2026-12");
    assert.equal(lastParcelMonth(plan), "2027-02");
  });

  it("isInstallment só é verdadeiro quando os dois campos estão preenchidos", () => {
    assert.equal(isInstallment({ installments_total: 3, installment_current: 1 }), true);
    assert.equal(isInstallment({ installments_total: null, installment_current: null }), false);
  });
});
