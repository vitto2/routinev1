import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayPoints, heatLevel, heatmapColumns, insightLines } from "@/lib/progress/evolution";
import type { FocusItem } from "@/lib/progress/focus";
import { habit, logsOn } from "./helpers";

const TODAY = "2026-10-01"; // quinta; a semana de hoje começa na segunda 2026-09-28

describe("grade de constância", () => {
  const ler = habit("ler", { schedule_type: "daily" }, "2026-07-01");
  const logs = logsOn("ler", ["2026-09-28", "2026-09-29", "2026-09-30"]);
  const columns = heatmapColumns([ler], logs, TODAY, 12);

  it("tem 12 semanas de 7 dias, e a última coluna é a semana de hoje", () => {
    assert.equal(columns.length, 12);
    assert.ok(columns.every((col) => col.length === 7));
    assert.equal(columns[11][0].date, "2026-09-28");
    assert.equal(columns[11][6].date, "2026-10-04");
  });

  it("a primeira coluna começa numa segunda 11 semanas antes", () => {
    assert.equal(columns[0][0].date, "2026-07-13");
  });

  it("dias depois de hoje são futuros e não têm porcentagem", () => {
    const future = columns[11].filter((c) => c.future).map((c) => c.date);
    assert.deepEqual(future, ["2026-10-02", "2026-10-03", "2026-10-04"]);
    // índice 3 é hoje (quinta), que ainda tem dado; o primeiro futuro é o índice 4 (sexta)
    assert.equal(columns[11][3].future, false);
    assert.equal(columns[11][4].percent, null);
  });

  it("hoje pendente conta como 0% (programado, não feito); dias feitos ficam em 100%", () => {
    const today = columns[11].find((c) => c.date === TODAY);
    assert.equal(today?.percent, 0);
    assert.equal(columns[11][0].percent, 1);
    assert.equal(columns[11][1].percent, 1);
  });
});

describe("pontos diários", () => {
  it("só conta hábitos de dia fixo: cota semanal não entra no dia", () => {
    const daily = habit("ler", { schedule_type: "daily" }, "2026-09-01");
    const weekly = habit("corrida", { schedule_type: "x_per_week", frequency_target: 2 }, "2026-09-01");
    const logs = logsOn("corrida", ["2026-09-28"]);
    const [point] = dayPoints([daily, weekly], logs, ["2026-09-28"]);
    assert.equal(point.scheduled, 1);
    assert.equal(point.completed, 0);
    assert.equal(point.percent, 0);
  });
});

describe("nível de cor da grade", () => {
  it("0 para vazio e zero, 4 para tudo feito, degraus no meio", () => {
    assert.equal(heatLevel(null), 0);
    assert.equal(heatLevel(0), 0);
    assert.equal(heatLevel(0.3), 1);
    assert.equal(heatLevel(0.5), 2);
    assert.equal(heatLevel(0.8), 3);
    assert.equal(heatLevel(1), 4);
  });
});

describe("frases de leitura", () => {
  const item = (name: string, patch: Partial<FocusItem>): FocusItem =>
    ({
      habit: habit(name, { schedule_type: "daily" }, "2026-07-01"),
      unit: "days",
      current: 0,
      best: 0,
      since: null,
      capped: false,
      quota: false,
      weekly: null,
      strip: [],
      todayScheduled: true,
      todayDone: false,
      rate30: null,
      nextMilestone: null,
      ...patch,
    }) as FocusItem;

  it("diz a variação do período com singular e plural", () => {
    const up = insightLines({ items: [], delta: 12, previousLabel: "30 dias anteriores" });
    assert.deepEqual(up, ["Você subiu 12 pontos em relação aos 30 dias anteriores."]);
    const down = insightLines({ items: [], delta: -1, previousLabel: "7 dias anteriores" });
    assert.deepEqual(down, ["Você caiu 1 ponto em relação aos 7 dias anteriores."]);
  });

  it("não afirma variação menor que 1 ponto nem sem base de comparação", () => {
    assert.deepEqual(insightLines({ items: [], delta: 0.4, previousLabel: "x" }), []);
    assert.deepEqual(insightLines({ items: [], delta: null, previousLabel: "x" }), []);
  });

  it("aponta o hábito mais constante (>= 80%) e um recorde parado", () => {
    const lines = insightLines({
      items: [
        item("Ler", { rate30: 0.9 }),
        item("Corrida", { current: 0, best: 9 }),
        item("Água", { rate30: 0.95 }),
      ],
      delta: null,
      previousLabel: "x",
    });
    assert.deepEqual(lines, [
      "Água é o hábito mais constante: 95% nos últimos 30 dias.",
      "Corrida tem recorde de 9 dias. Marque hoje para começar uma nova sequência.",
    ]);
  });

  it("nunca passa de três frases", () => {
    const lines = insightLines({
      items: [
        item("A", { rate30: 1 }),
        item("B", { current: 0, best: 30 }),
      ],
      delta: 5,
      previousLabel: "30 dias anteriores",
    });
    assert.ok(lines.length <= 3);
  });
});
