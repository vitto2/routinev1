import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dueDateFor,
  dueLabel,
  daysBetween,
  overdueInsight,
  pendingBills,
  pendingCentsByMonth,
  pendingInMonth,
  pendingTotals,
  scheduleLabel,
  type BillPaymentRow,
  type BillRow,
} from "@/lib/finance/bills";

function bill(overrides: Partial<BillRow> = {}): BillRow {
  return {
    id: "b1",
    user_id: "u1",
    description: "Conta de luz",
    amount_cents: 18000,
    category: "bills",
    payment_method: "pix",
    kind: "monthly",
    due_day: 10,
    start_month: "2026-06",
    due_on: null,
    active: true,
    note: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function paid(billId: string, period: string): BillPaymentRow {
  return { id: `p-${billId}-${period}`, user_id: "u1", bill_id: billId, period, entry_id: `e-${billId}-${period}`, created_at: "" };
}

describe("vencimento", () => {
  it("dia 31 em fevereiro vence no último dia (28, ou 29 em ano bissexto)", () => {
    const monthly = bill({ due_day: 31, start_month: "2026-01" });
    assert.equal(dueDateFor(monthly, "2026-02"), "2026-02-28");
    assert.equal(dueDateFor(monthly, "2028-02"), "2028-02-29");
    assert.equal(dueDateFor(monthly, "2026-04"), "2026-04-30");
  });

  it("conta mensal não vence antes do mês de início", () => {
    assert.equal(dueDateFor(bill({ start_month: "2026-06" }), "2026-05"), null);
    assert.equal(dueDateFor(bill({ start_month: "2026-06" }), "2026-06"), "2026-06-10");
  });

  it("conta avulsa vence só no mês da data", () => {
    const once = bill({ kind: "once", due_day: null, start_month: null, due_on: "2026-11-20" });
    assert.equal(dueDateFor(once, "2026-11"), "2026-11-20");
    assert.equal(dueDateFor(once, "2026-12"), null);
  });

  it("diferença de dias entre datas", () => {
    assert.equal(daysBetween("2026-12-02", "2026-12-10"), 8);
    assert.equal(daysBetween("2026-12-10", "2026-12-02"), -8);
    assert.equal(daysBetween("2026-02-28", "2026-03-01"), 1);
  });
});

describe("contas pendentes", () => {
  it("mostra as vencidas de meses anteriores até serem pagas, e não mostra as pagas", () => {
    const luz = bill({ start_month: "2026-06" });
    const payments = [paid("b1", "2026-11"), paid("b1", "2026-12")];
    const items = pendingBills({ bills: [luz], payments, today: "2026-12-02" });
    // de junho a outubro, todas vencidas (dia 10); novembro e dezembro estão pagas
    assert.deepEqual(items.map((item) => item.period), ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]);
    assert.ok(items.every((item) => item.overdue));
    assert.equal(items[0].dueDate, "2026-06-10");
  });

  it("vence logo: vencimento de hoje até 7 dias, e não vence logo depois disso", () => {
    const luz = bill({ start_month: "2026-12", due_day: 5 });
    const soon = pendingBills({ bills: [luz], payments: [], today: "2026-12-02" })[0];
    assert.equal(soon.days, 3);
    assert.equal(soon.dueSoon, true);
    assert.equal(soon.overdue, false);
    const later = pendingBills({ bills: [bill({ start_month: "2026-12", due_day: 20 })], payments: [], today: "2026-12-02" })[0];
    assert.equal(later.dueSoon, false);
    assert.equal(later.overdue, false);
  });

  it("conta avulsa vencida continua pendente até ser paga; avulsa de mês futuro não entra", () => {
    const ipva = bill({ id: "ipva", description: "IPVA", kind: "once", due_day: null, start_month: null, due_on: "2026-11-27" });
    const future = bill({ id: "seguro", description: "Seguro", kind: "once", due_day: null, start_month: null, due_on: "2027-01-15" });
    const items = pendingBills({ bills: [ipva, future], payments: [], today: "2026-12-02" });
    assert.deepEqual(items.map((item) => item.bill.description), ["IPVA"]);
    assert.equal(items[0].days, -5);
    assert.equal(items[0].overdue, true);
    assert.equal(pendingBills({ bills: [ipva], payments: [paid("ipva", "2026-11")], today: "2026-12-02" }).length, 0);
  });

  it("limite de 12 meses para contas mensais atrasadas", () => {
    const old = bill({ start_month: "2025-01" });
    const items = pendingBills({ bills: [old], payments: [], today: "2026-12-02" });
    assert.equal(items[0].period, "2025-12");
    assert.equal(items.length, 13);
  });

  it("conta encerrada não entra nas pendências", () => {
    assert.equal(pendingBills({ bills: [bill({ active: false })], payments: [], today: "2026-12-02" }).length, 0);
  });

  it("totais e frase de leitura para contas vencidas", () => {
    const luz = bill({ start_month: "2026-06" });
    const items = pendingBills({ bills: [luz], payments: [paid("b1", "2026-11"), paid("b1", "2026-12")], today: "2026-12-02" });
    const totals = pendingTotals(items);
    assert.equal(totals.count, 5);
    assert.equal(totals.cents, 5 * 18000);
    assert.equal(totals.overdueCount, 5);
    assert.equal(overdueInsight(items)?.replace(/\u00a0/g, " "), "Há R$ 900,00 em 5 contas vencidas.");
    assert.equal(overdueInsight([]), null);
  });
});

describe("contas no mês e na projeção", () => {
  it("pendentes de um mês excluem as pagas", () => {
    const luz = bill({ start_month: "2026-06" });
    const open = pendingInMonth([luz], [paid("b1", "2026-12")], "2026-12");
    assert.equal(open.length, 0);
    assert.equal(pendingInMonth([luz], [], "2026-12").length, 1);
  });

  it("projeção soma o valor pendente de cada mês", () => {
    const luz = bill({ start_month: "2026-06" });
    const internet = bill({ id: "b2", description: "Internet", amount_cents: 11990, due_day: 5, start_month: "2026-06" });
    assert.deepEqual(pendingCentsByMonth([luz, internet], [paid("b2", "2026-12")], "2026-12", 3), [18000, 18000 + 11990, 18000 + 11990]);
  });
});

describe("rótulos", () => {
  it("texto de vencimento e tom para cada situação", () => {
    const luz = bill({ start_month: "2026-06" });
    const item = (days: number) => ({
      bill: luz,
      period: "2026-12",
      dueDate: "2026-12-10",
      cents: 18000,
      days,
      overdue: days < 0,
      dueSoon: days >= 0 && days <= 7,
    });
    assert.deepEqual(dueLabel(item(-1)), { text: "Venceu ontem", tone: "danger" });
    assert.deepEqual(dueLabel(item(-3)), { text: "Venceu há 3 dias", tone: "danger" });
    assert.deepEqual(dueLabel(item(0)), { text: "Vence hoje", tone: "warning" });
    assert.deepEqual(dueLabel(item(2)), { text: "Vence em 2 dias", tone: "warning" });
    assert.deepEqual(dueLabel(item(20)), { text: "Vence dia 10", tone: "muted" });
  });

  it("programação da conta", () => {
    assert.equal(scheduleLabel(bill({ due_day: 10 })), "Todo mês, dia 10");
    assert.equal(scheduleLabel(bill({ kind: "once", due_on: "2026-11-27", due_day: null, start_month: null })), "Vence em 27/11/2026");
  });
});
