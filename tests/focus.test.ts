import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeStreak } from "@/lib/scoring";
import { focusDayState, focusItems, heroFocus, nextMilestone } from "@/lib/progress/focus";
import type { HabitLog } from "@/types/domain";
import { habit, log, logsOn, mergeLogs } from "./helpers";

// Hoje é quinta 2026-10-01. A semana vai de segunda 2026-09-28 a domingo 2026-10-04.
const TODAY = "2026-10-01";

/** Logs concluídos de um hábito, indexados por data (formato que computeStreak recebe). */
function byDate(habitId: string, dates: string[]): Map<string, HabitLog> {
  return new Map(dates.map((d) => [d, log(habitId, d)[1]] as [string, HabitLog]));
}

function rangeDays(from: string, to: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (cursor <= end) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

describe("sequência e 'desde quando'", () => {
  it("'since' é o primeiro dia da sequência atual, não o da maior", () => {
    const daily = habit("ler", { schedule_type: "daily" }, "2026-09-01");
    const logs = byDate("ler", [
      "2026-09-10", "2026-09-11", "2026-09-12", // sequência antiga de 3
      "2026-09-27", "2026-09-28", "2026-09-29", "2026-09-30", // sequência atual de 4
    ]);
    const s = computeStreak(daily, logs, TODAY);
    assert.equal(s.current, 4);
    assert.equal(s.best, 4);
    assert.equal(s.since, "2026-09-27");
  });

  it("hoje pendente não quebra e mantém o início da sequência", () => {
    const daily = habit("agua", { schedule_type: "daily" }, "2026-09-01");
    const s = computeStreak(daily, byDate("agua", ["2026-09-29", "2026-09-30"]), TODAY);
    assert.equal(s.current, 2);
    assert.equal(s.since, "2026-09-29");
  });

  it("dia programado sem registro zera a sequência e o 'desde'", () => {
    const daily = habit("agua", { schedule_type: "daily" }, "2026-09-01");
    const s = computeStreak(daily, byDate("agua", ["2026-09-28"]), TODAY);
    assert.equal(s.current, 0);
    assert.equal(s.since, null);
    assert.equal(s.best, 1);
  });

  it("cota semanal conta semanas e 'desde' é a segunda da primeira semana", () => {
    // 2 vezes por semana. Semanas de 07/09, 14/09 e 21/09 batidas; a atual (28/09) tem 1 de 2 e ainda não
    // quebrou, então a sequência continua em 3 semanas.
    const quota = habit("corrida", { schedule_type: "x_per_week", frequency_target: 2 }, "2026-09-01");
    const logs = byDate("corrida", [
      "2026-09-07", "2026-09-08",
      "2026-09-14", "2026-09-15",
      "2026-09-21", "2026-09-22",
      "2026-09-28",
    ]);
    const s = computeStreak(quota, logs, TODAY);
    assert.equal(s.unit, "weeks");
    assert.equal(s.current, 3);
    assert.equal(s.since, "2026-09-07");
  });
});

describe("focusItems", () => {
  const ler = habit("ler", { schedule_type: "daily" }, "2026-08-01");
  const treino = habit("treino", { schedule_type: "weekdays", weekdays: [1, 2, 4, 5] }, "2026-08-01");
  const agua = habit("agua", { schedule_type: "x_per_week", frequency_target: 3 }, "2026-08-01");
  const inativo = { ...habit("velho", { schedule_type: "daily" }, "2026-08-01"), active: false };

  // ler: 20 a 30 de setembro. treino: segunda e terça (28 e 29). agua: 2 de 3 nesta semana.
  const logs = mergeLogs(
    logsOn("ler", rangeDays("2026-09-20", "2026-09-30")),
    logsOn("treino", ["2026-09-28", "2026-09-29"]),
    logsOn("agua", ["2026-09-28", "2026-09-29"]),
  );

  it("ordena dias antes de semanas e a maior sequência primeiro; ignora hábitos inativos", () => {
    const items = focusItems([agua, treino, ler, inativo], logs, TODAY);
    assert.deepEqual(
      items.map((i) => i.habit.id),
      ["ler", "treino", "agua"],
    );
  });

  it("mostra a sequência, o 'desde' e o próximo marco de cada hábito", () => {
    const [first, second] = focusItems([ler, treino], logs, TODAY);
    assert.equal(first.habit.id, "ler");
    assert.equal(first.current, 11);
    assert.equal(first.since, "2026-09-20");
    assert.equal(first.nextMilestone, 14);
    assert.equal(second.current, 2);
    assert.equal(second.since, "2026-09-28");
    assert.equal(second.nextMilestone, 3);
  });

  it("faixa de 14 dias com estados e 'hoje' como pendente", () => {
    const [ler1] = focusItems([ler], logs, TODAY);
    assert.equal(ler1.strip.length, 14);
    assert.equal(ler1.strip[0].date, "2026-09-18");
    assert.equal(ler1.strip[0].state, "missed");
    assert.equal(ler1.strip[2].state, "done");
    assert.equal(ler1.strip[12].state, "done");
    assert.equal(ler1.strip[13].date, TODAY);
    assert.equal(ler1.strip[13].state, "pending");
    assert.equal(ler1.todayDone, false);
    assert.equal(ler1.todayScheduled, true);
  });

  it("dias fora da agenda aparecem como 'off' (treino não é seg/ter/qui/sex na quarta)", () => {
    const [, treino1] = focusItems([ler, treino], logs, TODAY);
    assert.equal(treino1.strip.find((d) => d.date === "2026-09-30")?.state, "off");
    assert.equal(treino1.strip.find((d) => d.date === "2026-09-28")?.state, "done");
  });

  it("taxa de 30 dias conta os dias programados, com hoje pendente no denominador", () => {
    const [ler1] = focusItems([ler], logs, TODAY);
    assert.ok(ler1.rate30 !== null);
    assert.ok(Math.abs(ler1.rate30 - 11 / 30) < 1e-9);
  });

  it("cota semanal mostra o progresso da semana e não tem faixa diária", () => {
    const [, , aguaItem] = focusItems([agua, treino, ler], logs, TODAY);
    assert.equal(aguaItem.quota, true);
    assert.deepEqual(aguaItem.weekly, { done: 2, target: 3 });
    assert.deepEqual(aguaItem.strip, []);
    assert.equal(aguaItem.nextMilestone, 4);
  });

  it("marca 'capped' quando a janela corta a sequência", () => {
    const [ler1] = focusItems([ler], logs, TODAY, 5);
    assert.equal(ler1.current, 5);
    assert.equal(ler1.capped, true);
  });

  it("hero é a maior sequência em dias em andamento, ou null", () => {
    const items = focusItems([ler, treino, agua], logs, TODAY);
    assert.equal(heroFocus(items)?.habit.id, "ler");
    const none = focusItems([habit("nada", { schedule_type: "daily" }, "2026-08-01")], new Map(), TODAY);
    assert.equal(heroFocus(none), null);
  });
});

describe("marcos e estados de dia", () => {
  it("próximo marco em dias e em semanas", () => {
    assert.equal(nextMilestone(0, "days"), 3);
    assert.equal(nextMilestone(7, "days"), 14);
    assert.equal(nextMilestone(365, "days"), null);
    assert.equal(nextMilestone(3, "weeks"), 4);
    assert.equal(nextMilestone(52, "weeks"), null);
  });

  it("medição com valor parcial é 'partial', mesmo hoje", () => {
    const water = { ...habit("agua", { schedule_type: "daily" }, "2026-09-01"), tracking_type: "quantity" as const };
    const partial = { ...log("agua", TODAY, false)[1], value: 500 };
    assert.equal(focusDayState(water, partial, TODAY, TODAY), "partial");
    assert.equal(focusDayState(water, undefined, TODAY, TODAY), "pending");
    assert.equal(focusDayState(water, undefined, "2026-09-30", TODAY), "missed");
  });
});
