import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  monthInsights,
  monthSummary,
  occurrenceDate,
  occurrencesInMonth,
  openDebts,
  upcomingExpenses,
  type FinanceEntry,
} from "@/lib/finance/summary";

let seq = 0;
function entry(partial: Partial<FinanceEntry> & Pick<FinanceEntry, "kind" | "amount_cents" | "occurred_on">): FinanceEntry {
  seq += 1;
  return {
    id: `e${seq}`,
    user_id: "u1",
    description: `Lançamento ${seq}`,
    category: partial.kind === "income" ? "salary" : "food",
    payment_method: "pix",
    installments_total: null,
    installment_current: null,
    recurring: false,
    note: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...partial,
  };
}

describe("ocorrências por mês", () => {
  it("lançamento simples conta só no próprio mês", () => {
    const e = entry({ kind: "expense", amount_cents: 2500, occurred_on: "2026-03-10" });
    assert.equal(occurrencesInMonth([e], "2026-03").length, 1);
    assert.equal(occurrencesInMonth([e], "2026-04").length, 0);
  });

  it("fixo mensal conta em todo mês, a partir do mês do lançamento", () => {
    const salary = entry({
      kind: "income",
      amount_cents: 500000,
      occurred_on: "2026-03-05",
      recurring: true,
      category: "salary",
    });
    assert.equal(occurrencesInMonth([salary], "2026-02").length, 0);
    assert.equal(occurrencesInMonth([salary], "2026-03").length, 1);
    assert.equal(occurrencesInMonth([salary], "2027-12")[0].cents, 500000);
  });

  it("parcelas caem mês a mês: as já feitas são 'done' e as demais 'pending'", () => {
    // compra em 31/03, 3x de R$ 100,00, com a parcela 1 já feita
    const e = entry({
      kind: "expense",
      amount_cents: 30000,
      occurred_on: "2026-03-31",
      installments_total: 3,
      installment_current: 1,
    });
    const march = occurrencesInMonth([e], "2026-03");
    const april = occurrencesInMonth([e], "2026-04");
    const may = occurrencesInMonth([e], "2026-05");
    assert.equal(march[0].status, "done");
    assert.equal(april[0].status, "pending");
    assert.equal(april[0].cents, 10000);
    assert.equal(may[0].parcel?.index, 3);
    assert.equal(occurrencesInMonth([e], "2026-06").length, 0);
  });

  it("dia 31 vira o último dia do mês em abril", () => {
    const e = entry({
      kind: "expense",
      amount_cents: 1000,
      occurred_on: "2026-03-31",
      installments_total: 2,
      installment_current: 1,
    });
    assert.equal(occurrenceDate(e, "2026-04"), "2026-04-30");
    assert.equal(occurrenceDate(e, "2026-03"), "2026-03-31");
  });
});

describe("resumo do mês", () => {
  it("separa entradas e saídas e calcula saldo, categorias e formas de pagamento", () => {
    const entries = [
      entry({ kind: "income", amount_cents: 300000, occurred_on: "2026-03-05", category: "salary" }),
      entry({ kind: "expense", amount_cents: 60000, occurred_on: "2026-03-10", category: "food", payment_method: "credit" }),
      entry({ kind: "expense", amount_cents: 20000, occurred_on: "2026-03-12", category: "transport", payment_method: "pix" }),
      entry({ kind: "expense", amount_cents: 20000, occurred_on: "2026-03-20", category: "food", payment_method: "pix" }),
    ];
    const s = monthSummary(entries, "2026-03");
    assert.equal(s.incomeCents, 300000);
    assert.equal(s.expenseCents, 100000);
    assert.equal(s.balanceCents, 200000);
    assert.deepEqual(
      s.expenseByCategory.map((c) => [c.key, c.cents, c.percent]),
      [
        ["food", 80000, 80],
        ["transport", 20000, 20],
      ],
    );
    assert.deepEqual(
      s.expenseByPayment.map((c) => [c.key, c.percent]),
      [
        ["credit", 60],
        ["pix", 40],
      ],
    );
  });

  it("saldo negativo quando as saídas passam das entradas", () => {
    const s = monthSummary([entry({ kind: "expense", amount_cents: 5000, occurred_on: "2026-03-02" })], "2026-03");
    assert.equal(s.balanceCents, -5000);
  });
});

describe("projeção e dívidas", () => {
  it("compromissos dos próximos meses somam parcelas e fixos", () => {
    const entries = [
      entry({
        kind: "expense",
        amount_cents: 30000,
        occurred_on: "2026-03-31",
        installments_total: 3,
        installment_current: 1,
      }),
      entry({ kind: "expense", amount_cents: 9900, occurred_on: "2026-01-10", recurring: true, category: "subscriptions" }),
    ];
    assert.deepEqual(upcomingExpenses(entries, "2026-04", 3), [
      { month: "2026-04", cents: 10000 + 9900 },
      { month: "2026-05", cents: 10000 + 9900 },
      { month: "2026-06", cents: 9900 },
    ]);
  });

  it("dívidas em aberto: só parcelas por vencer, da que termina antes para a que termina depois", () => {
    const entries = [
      entry({
        kind: "expense",
        amount_cents: 120000,
        occurred_on: "2026-01-10",
        installments_total: 12,
        installment_current: 3,
        description: "Notebook",
      }),
      entry({
        kind: "expense",
        amount_cents: 30000,
        occurred_on: "2026-02-10",
        installments_total: 3,
        installment_current: 3,
        description: "Quitada",
      }),
      entry({
        kind: "expense",
        amount_cents: 60000,
        occurred_on: "2026-03-01",
        installments_total: 6,
        installment_current: 1,
        description: "Sofá",
      }),
    ];
    const debts = openDebts(entries);
    assert.deepEqual(
      debts.map((d) => d.entry.description),
      ["Sofá", "Notebook"],
    );
    assert.equal(debts[1].remainingCount, 9);
    assert.equal(debts[1].remainingCents, 90000);
    assert.equal(debts[1].nextMonth, "2026-04");
    assert.equal(debts[1].lastMonth, "2026-12");
  });
});

describe("leitura do mês", () => {
  it("frases com fatos: variação, maior categoria, forma dominante e dívidas", () => {
    const previous = monthSummary(
      [entry({ kind: "expense", amount_cents: 100000, occurred_on: "2026-02-10" })],
      "2026-02",
    );
    const current = monthSummary(
      [
        entry({
          kind: "expense",
          amount_cents: 120000,
          occurred_on: "2026-03-10",
          category: "food",
          payment_method: "credit",
        }),
      ],
      "2026-03",
    );
    const debts = openDebts([
      entry({ kind: "expense", amount_cents: 60000, occurred_on: "2026-01-10", installments_total: 6, installment_current: 1 }),
    ]);
    const lines = monthInsights(current, previous, debts);
    assert.ok(lines.includes("As saídas subiram 20% em relação ao mês anterior."));
    assert.ok(lines.some((line) => line.startsWith("Alimentação foi o maior gasto")));
    assert.ok(lines.some((line) => line.startsWith("Crédito concentrou 100%")));
    assert.ok(lines.some((line) => line.includes("para pagar.")));
  });

  it("sem movimento não inventa comparação", () => {
    const empty = monthSummary([], "2026-03");
    assert.deepEqual(monthInsights(empty, empty, []), []);
  });
});
