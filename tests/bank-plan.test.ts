import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { importWindow, planImport } from "@/lib/bank/plan";
import { findDuplicateCandidate, matchesAnyRule, type EntryLite } from "@/lib/bank/reconcile";
import { blockingItemProblem, ignoredReasonLabel, isStale, itemStatusLabel, timeAgoLabel } from "@/lib/bank/status";

const base = { timeZone: "America/Sao_Paulo", rules: [] as string[] };

describe("planImport", () => {
  it("só traz transações liquidadas (POSTED); as pendentes ficam para a próxima sincronização", () => {
    const rows = planImport(
      [
        { id: "p1", description: "Mercado", amount: -50, date: "2026-11-20T00:00:00.000Z", status: "PENDING" },
        { id: "p2", description: "Mercado", amount: -50, date: "2026-11-20T00:00:00.000Z", status: "POSTED" },
      ],
      { ...base, accountType: "BANK" },
    );
    assert.deepEqual(
      rows.map((row) => row.external_id),
      ["p2"],
    );
  });

  it("monta a linha pronta para revisão, com data de calendário e centavos", () => {
    const [row] = planImport(
      [{ id: "t1", description: "  Uber *TRIP  ", amount: 23.45, date: "2026-11-27T00:00:00.000Z", status: "POSTED" }],
      { ...base, accountType: "CREDIT" },
    );
    assert.deepEqual(row, {
      external_id: "t1",
      account_kind: "credit",
      kind: "expense",
      amount_cents: 2345,
      occurred_on: "2026-11-27",
      description: "Uber *TRIP",
      category: "transport",
      payment_method: "credit",
      installment_label: null,
      status: "new",
      ignored_reason: null,
    });
  });

  it("regra do usuário ignora a descrição nos imports seguintes", () => {
    const [row] = planImport(
      [{ id: "t2", description: "Transferência Caixinha Nubank", amount: -100, date: "2026-11-20", status: "POSTED" }],
      { ...base, accountType: "BANK", rules: ["caixinha"] },
    );
    assert.equal(row.status, "ignored");
    assert.equal(row.ignored_reason, "rule");
  });

  it("pagamento de fatura na conta corrente vira ignorado, com motivo próprio", () => {
    const [row] = planImport(
      [{ id: "t3", description: "Pagamento de fatura", amount: -1000, date: "2026-11-10", status: "POSTED" }],
      { ...base, accountType: "BANK" },
    );
    assert.equal(row.status, "ignored");
    assert.equal(row.ignored_reason, "card_payment");
  });

  it("parcela do cartão fica anotada na linha", () => {
    const [row] = planImport(
      [
        {
          id: "t4",
          description: "Loja X",
          amount: 150,
          date: "2026-11-05",
          status: "POSTED",
          creditCardMetadata: { installmentNumber: 3, totalInstallments: 10 },
        },
      ],
      { ...base, accountType: "CREDIT" },
    );
    assert.equal(row.installment_label, "Parcela 3 de 10");
  });

  it("valor zero é descartado", () => {
    assert.deepEqual(
      planImport([{ id: "t5", description: "Zero", amount: 0, date: "2026-11-05", status: "POSTED" }], {
        ...base,
        accountType: "BANK",
      }),
      [],
    );
  });
});

describe("importWindow", () => {
  it("a primeira sincronização olha 60 dias para trás", () => {
    assert.deepEqual(importWindow(null, "2026-12-04"), { dateFrom: "2026-10-05", dateTo: "2026-12-04" });
  });

  it("depois, volta 5 dias antes da última sincronização", () => {
    assert.deepEqual(importWindow("2026-11-30", "2026-12-04"), { dateFrom: "2026-11-25", dateTo: "2026-12-04" });
  });
});

describe("lançamento que pode ser a mesma compra", () => {
  const entries: EntryLite[] = [
    { id: "e1", kind: "expense", amount_cents: 4990, occurred_on: "2026-11-20", description: "Netflix" },
    { id: "e2", kind: "expense", amount_cents: 4990, occurred_on: "2026-11-23", description: "Netflix mês" },
    { id: "e3", kind: "income", amount_cents: 4990, occurred_on: "2026-11-20", description: "Freela" },
  ];

  it("acha o de mesmo sentido e valor mais próximo em data", () => {
    const found = findDuplicateCandidate({ kind: "expense", amount_cents: 4990, occurred_on: "2026-11-22" }, entries);
    assert.equal(found?.id, "e2");
  });

  it("não sugere entrada para uma saída, nem data fora da janela de 3 dias", () => {
    assert.equal(findDuplicateCandidate({ kind: "expense", amount_cents: 4990, occurred_on: "2026-11-30" }, entries), null);
  });

  it("valor diferente não casa", () => {
    assert.equal(findDuplicateCandidate({ kind: "expense", amount_cents: 4991, occurred_on: "2026-11-20" }, entries), null);
  });
});

describe("regras do usuário", () => {
  it("compara sem acento e sem caixa", () => {
    assert.equal(matchesAnyRule("TRANSFERÊNCIA para CAIXINHA", ["caixinha"]), true);
    assert.equal(matchesAnyRule("Mercado", ["merc"]), true);
    assert.equal(matchesAnyRule("Mercado", ["padaria"]), false);
  });

  it("regra de um caractere é ignorada, para não apagar tudo por engano", () => {
    assert.equal(matchesAnyRule("qualquer coisa", ["a"]), false);
  });
});

describe("situação do banco", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");

  it("sincronização com mais de 12 h, ou nunca, está desatualizada", () => {
    assert.equal(isStale(null, now), true);
    assert.equal(isStale("2026-12-04T11:00:00Z", now), false);
    assert.equal(isStale("2026-12-03T23:00:00Z", now), true);
  });

  it("rótulos de tempo desde a última sincronização", () => {
    assert.equal(timeAgoLabel(null, now), "nunca");
    assert.equal(timeAgoLabel("2026-12-04T11:58:00Z", now), "há 2 min");
    assert.equal(timeAgoLabel("2026-12-04T09:00:00Z", now), "há 3 h");
    assert.equal(timeAgoLabel("2026-12-03T11:00:00Z", now), "há 1 dia");
    assert.equal(timeAgoLabel("2026-12-01T12:00:00Z", now), "há 3 dias");
  });

  it("bloqueia a leitura quando o Nubank pede nova autorização, e só nesse caso", () => {
    assert.match(blockingItemProblem("LOGIN_ERROR") ?? "", /reconecte/);
    assert.equal(blockingItemProblem("UPDATED"), null);
    assert.equal(blockingItemProblem("OUTDATED"), null);
  });

  it("nomes dos status e dos motivos de ignorar", () => {
    assert.equal(itemStatusLabel(null), "Ainda não verificado");
    assert.equal(itemStatusLabel("UPDATED"), "Conectado");
    assert.equal(itemStatusLabel("WEIRD"), "WEIRD");
    assert.equal(ignoredReasonLabel("card_payment"), "Pagamento de fatura");
    assert.equal(ignoredReasonLabel(null), "Ignorada");
  });
});
