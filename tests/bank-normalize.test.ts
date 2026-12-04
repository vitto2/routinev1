import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  amountToCents,
  calendarDate,
  classifyTransaction,
  installmentLabel,
  isCardPaymentText,
  normalizeText,
  paymentMethodFor,
  suggestCategory,
} from "@/lib/bank/normalize";

describe("valores e datas do Pluggy", () => {
  it("converte decimal em centavos sem erro de ponto flutuante", () => {
    assert.equal(amountToCents(12.5), 1250);
    assert.equal(amountToCents(-0.1 - 0.2), 30);
    assert.equal(amountToCents(-89.9), 8990);
  });

  it("data à meia-noite UTC continua sendo o dia da compra", () => {
    assert.equal(calendarDate("2026-11-27T00:00:00.000Z", "America/Sao_Paulo"), "2026-11-27");
    assert.equal(calendarDate("2026-11-27", "America/Sao_Paulo"), "2026-11-27");
  });

  it("horário fora da meia-noite converte para o fuso do usuário", () => {
    // 02:30 UTC de 27/11 são 23:30 de 26/11 em São Paulo (UTC-3)
    assert.equal(calendarDate("2026-11-27T02:30:00.000Z", "America/Sao_Paulo"), "2026-11-26");
  });
});

describe("texto", () => {
  it("normaliza acento, caixa e espaços", () => {
    assert.equal(normalizeText("  Pagamento  de   FATURA "), "pagamento de fatura");
    assert.equal(normalizeText("Transferência"), "transferencia");
  });

  it("reconhece pagamento de fatura, mas não uma compra comum", () => {
    assert.equal(isCardPaymentText("Pagamento da fatura do cartão"), true);
    assert.equal(isCardPaymentText("Pagamento Mercado"), false);
  });
});

describe("classificação", () => {
  it("cartão: compra positiva é saída no crédito", () => {
    const c = classifyTransaction({ accountType: "CREDIT", amount: 89.9, description: "IFOOD *RESTAURANTE" });
    assert.ok(c);
    assert.equal(c.kind, "expense");
    assert.equal(c.status, "new");
    assert.equal(c.amountCents, 8990);
    assert.equal(c.accountKind, "credit");
    assert.equal(c.paymentMethod, "credit");
    assert.equal(c.category, "food");
  });

  it("cartão: valor negativo (pagamento ou estorno) fica ignorado", () => {
    const c = classifyTransaction({ accountType: "CREDIT", amount: -350, description: "Pagamento recebido" });
    assert.equal(c?.status, "ignored");
    assert.equal(c?.ignoredReason, "card_credit");
    assert.equal(c?.kind, "income");
  });

  it("conta: saída (negativa) vira despesa, com forma e categoria sugeridas", () => {
    const c = classifyTransaction({ accountType: "BANK", amount: -42, description: "Transferência enviada pelo Pix - Padaria" });
    assert.equal(c?.kind, "expense");
    assert.equal(c?.paymentMethod, "pix");
    assert.equal(c?.category, "food");
  });

  it("conta: entrada (positiva) vira receita", () => {
    const c = classifyTransaction({ accountType: "BANK", amount: 3200, description: "Salário Empresa X" });
    assert.equal(c?.kind, "income");
    assert.equal(c?.category, "salary");
  });

  it("pagamento de fatura saindo da conta corrente fica ignorado (as compras do cartão já contam)", () => {
    const c = classifyTransaction({ accountType: "BANK", amount: -1280.5, description: "Pagamento de fatura" });
    assert.equal(c?.status, "ignored");
    assert.equal(c?.ignoredReason, "card_payment");
  });

  it("valor zero não entra", () => {
    assert.equal(classifyTransaction({ accountType: "BANK", amount: 0, description: "x" }), null);
  });

  it("parcela vira rótulo; sem metadados não há rótulo", () => {
    assert.equal(installmentLabel({ installmentNumber: 2, totalInstallments: 6 }), "Parcela 2 de 6");
    assert.equal(installmentLabel({ installmentNumber: null, totalInstallments: null }), null);
    assert.equal(installmentLabel(undefined), null);
    assert.equal(installmentLabel({ installmentNumber: 1, totalInstallments: 1 }), null);
  });

  it("descrição desconhecida cai em Outros (saída) ou Outras receitas (entrada)", () => {
    assert.equal(suggestCategory("expense", "Compra xyz"), "other");
    assert.equal(suggestCategory("income", "Depósito xyz"), "other_income");
  });

  it("forma de pagamento: débito, boleto e TED", () => {
    assert.equal(paymentMethodFor("checking", "Compra no débito Farmácia"), "debit");
    assert.equal(paymentMethodFor("checking", "Pagamento de boleto"), "boleto");
    assert.equal(paymentMethodFor("checking", "TED recebida"), "transfer");
  });
});
