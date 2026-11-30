import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPendingText, pendingNotificationText, type Db } from "@/lib/notifications/pendentes";
import { fakeDb, type Tables } from "./helpers/fake-db";

// Terça-feira, 1 de dezembro de 2026, em São Paulo (UTC-3, sem horário de verão).
const DAY = "2026-12-01";

function tables(): Tables {
  return {
    profiles: [{ id: "u1", timezone: "America/Sao_Paulo" }],
    tasks: [
      { id: "t1", user_id: "u1", title: "Pagar conta", due_date: DAY, due_time: null, completed: false },
      { id: "t2", user_id: "u1", title: "Relatório", due_date: "2026-11-27", due_time: null, completed: false },
      { id: "t3", user_id: "u1", title: "Amanhã", due_date: "2026-12-02", due_time: null, completed: false },
      { id: "t4", user_id: "u1", title: "Já feita", due_date: DAY, due_time: null, completed: true },
    ],
    habits: [
      {
        id: "h1",
        user_id: "u1",
        name: "Beber água",
        active: true,
        habit_schedules: [
          {
            schedule_type: "daily",
            start_date: "2026-11-01",
            end_date: null,
            weekdays: null,
            frequency_target: null,
            interval_days: null,
            specific_date: null,
          },
        ],
      },
    ],
    habit_logs: [],
  };
}

const db = (t: Tables = tables()) => fakeDb(t) as unknown as Db;

describe("texto do aviso (sem banco)", () => {
  it("nada pendente: texto vazio, então o atalho não notifica", () => {
    assert.equal(buildPendingText({ overdue: [], today: [], habitsLeft: 0 }), "");
  });

  it("atrasadas aparecem antes das de hoje", () => {
    assert.equal(
      buildPendingText({ overdue: ["Relatório"], today: ["Pagar conta", "Ligar"], habitsLeft: 0 }),
      "Atrasadas: Relatório. Hoje: Pagar conta, Ligar.",
    );
  });

  it("hábitos pendentes entram como resumo", () => {
    assert.equal(
      buildPendingText({ overdue: [], today: ["Pagar conta"], habitsLeft: 1 }),
      "1 hábito pendente. Hoje: Pagar conta.",
    );
  });

  it("lista longa vira 'e mais N'", () => {
    assert.equal(
      buildPendingText({ overdue: [], today: ["A", "B", "C", "D"], habitsLeft: 0 }),
      "Hoje: A, B, C e mais 1.",
    );
  });
});

describe("pendências do usuário (banco falso)", () => {
  it("ao meio-dia: atrasadas e de hoje, sem a de amanhã nem a já feita", async () => {
    const text = await pendingNotificationText(db(), "u1", new Date("2026-12-01T15:02:00Z"));
    assert.equal(text, "Atrasadas: Relatório. Hoje: Pagar conta.");
  });

  it("de manhã, o texto também conta o hábito ainda não feito", async () => {
    const text = await pendingNotificationText(db(), "u1", new Date("2026-12-01T12:02:00Z"));
    assert.equal(text, "1 hábito pendente. Atrasadas: Relatório. Hoje: Pagar conta.");
  });

  it("hábito já feito no dia não entra no resumo", async () => {
    const t = tables();
    t.habit_logs.push({ habit_id: "h1", user_id: "u1", log_date: DAY, completed: true });
    const text = await pendingNotificationText(db(t), "u1", new Date("2026-12-01T12:02:00Z"));
    assert.equal(text, "Atrasadas: Relatório. Hoje: Pagar conta.");
  });

  it("sem tarefas pendentes, o texto é vazio", async () => {
    const t = tables();
    t.tasks = t.tasks.filter((task) => task.completed === true);
    const text = await pendingNotificationText(db(t), "u1", new Date("2026-12-01T15:02:00Z"));
    assert.equal(text, "");
  });

  it("o dia é decidido pelo fuso do perfil", async () => {
    // 02:30 UTC de 2 de dezembro = 23:30 de 1 de dezembro em São Paulo.
    // Pelo fuso do perfil, "amanhã" (2/12) ainda não é hoje e fica de fora.
    const text = await pendingNotificationText(db(), "u1", new Date("2026-12-02T02:30:00Z"));
    assert.equal(text, "Atrasadas: Relatório. Hoje: Pagar conta.");
  });
});
