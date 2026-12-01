import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildHome, HOME_WEEKS, type HomeInput } from "@/lib/progress/home";
import type { Pillar } from "@/types/domain";
import { habit, logsOn, mergeLogs } from "./helpers";

const TODAY = "2026-10-01";

const pillar = {
  id: "corpo",
  user_id: "u",
  name: "Corpo",
  color: "#10b981",
  icon: "Dumbbell",
} as unknown as Pillar;

function input(patch: Partial<HomeInput> = {}): HomeInput {
  const ler = { ...habit("ler", { schedule_type: "daily" }, "2026-08-01"), color: "#6366f1" };
  const treino = {
    ...habit("treino", { schedule_type: "daily" }, "2026-08-01"),
    pillar_id: "corpo",
  };
  return {
    habits: [treino, ler],
    logs: mergeLogs(
      logsOn("ler", ["2026-09-20", "2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-09-25", "2026-09-26", "2026-09-27", "2026-09-28", "2026-09-29", "2026-09-30"]),
      logsOn("treino", ["2026-09-30"]),
    ),
    pillars: [pillar],
    tasks: [],
    today: TODAY,
    hour: 9,
    period: 30,
    displayName: "Ana Maria",
    ...patch,
  };
}

describe("buildHome", () => {
  it("saudação pela hora e pelo primeiro nome", () => {
    assert.equal(buildHome(input({ hour: 9 })).greeting, "Bom dia, Ana.");
    assert.equal(buildHome(input({ hour: 14, displayName: null })).greeting, "Boa tarde.");
    assert.equal(buildHome(input({ hour: 21, displayName: null })).greeting, "Boa noite.");
  });

  it("destaque é o hábito com mais dias seguidos; linhas vão do maior para o menor", () => {
    const view = buildHome(input());
    assert.equal(view.hero?.item.habit.id, "ler");
    assert.deepEqual(view.rows.map((row) => row.item.habit.id), ["ler", "treino"]);
  });

  it("cor e ícone do pilar entram quando o hábito não tem os seus", () => {
    const view = buildHome(input());
    const treino = view.rows.find((row) => row.item.habit.id === "treino");
    assert.equal(treino?.color, "#10b981");
    assert.equal(treino?.icon, "Dumbbell");
  });

  it("luzes da rotina: só sequências de dias em andamento, com a cor do hábito", () => {
    const view = buildHome(input());
    assert.equal(view.lightSources.length, 2);
    assert.equal(view.lightSources[0].color, "#6366f1");
    assert.ok(view.lightSources.every((s) => s.strength > 0 && s.strength <= 1));
  });

  it("sem hábitos ativos: nenhum destaque e nenhuma linha", () => {
    const view = buildHome(input({ habits: [] }));
    assert.equal(view.hasHabits, false);
    assert.equal(view.hero, null);
    assert.deepEqual(view.rows, []);
  });

  it("desafios: só os em andamento; os encerrados ficam de fora", () => {
    const active = {
      ...habit("desafio", { schedule_type: "daily" }, "2026-09-01"),
      challenge_days: 21,
      challenge_start_date: "2026-09-20",
    };
    const finished = {
      ...habit("antigo", { schedule_type: "daily" }, "2026-06-01"),
      challenge_days: 21,
      challenge_start_date: "2026-07-01",
    };
    const view = buildHome(input({ habits: [active, finished] }));
    assert.deepEqual(view.challenges.map((c) => c.habitId), ["desafio"]);
  });

  it("leitura tem no máximo três frases e o mapa tem 12 semanas", () => {
    const view = buildHome(input());
    assert.ok(view.insights.length <= 3);
    assert.equal(view.heat.length, HOME_WEEKS);
    assert.equal(view.weekly.length, HOME_WEEKS);
  });
});
