import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EVENING_HOURS,
  NUDGE_HOURS,
  dueNudgeSlot,
  inWindow,
  isHabitReminderDue,
  isTaskReminderDue,
  localMoment,
  nudgeKey,
  summarizeTitles,
  timeToMinutes,
} from "@/lib/notifications/schedule";
import {
  isValidVapidPrivateKey,
  isValidVapidPublicKey,
  normalizeVapidSubject,
} from "@/lib/notifications/vapid";

describe("momento local", () => {
  it("23:50 em São Paulo continua no mesmo dia (UTC já virou)", () => {
    const m = localMoment(new Date("2026-10-02T02:50:00Z"), "America/Sao_Paulo");
    assert.equal(m.date, "2026-10-01");
    assert.equal(m.minutes, 23 * 60 + 50);
  });

  it("o mesmo instante em Tóquio já é outro dia", () => {
    assert.equal(localMoment(new Date("2026-10-02T02:50:00Z"), "Asia/Tokyo").date, "2026-10-02");
  });
});

describe("janelas de lembrete", () => {
  it("tarefas pendentes às 9h, 12h, 15h, 18h e 21h", () => {
    assert.deepEqual([...NUDGE_HOURS], [9, 12, 15, 18, 21]);
  });

  it("noite 18h-22h (revisão semanal)", () => {
    assert.equal(inWindow(17, EVENING_HOURS), false);
    assert.equal(inWindow(18, EVENING_HOURS), true);
    assert.equal(inWindow(21, EVENING_HOURS), true);
    assert.equal(inWindow(22, EVENING_HOURS), false);
  });

  it("tarefa às 15:00 avisa de 14:45 até 15:59", () => {
    const task = { due_date: "2026-10-01", due_time: "15:00:00" };
    const at = (iso: string) => localMoment(new Date(iso), "America/Sao_Paulo");
    assert.equal(isTaskReminderDue(task, at("2026-10-01T17:44:00Z")), false);
    assert.equal(isTaskReminderDue(task, at("2026-10-01T17:45:00Z")), true);
    assert.equal(isTaskReminderDue(task, at("2026-10-01T18:59:00Z")), true);
    assert.equal(isTaskReminderDue(task, at("2026-10-01T19:00:00Z")), false);
    assert.equal(
      isTaskReminderDue({ ...task, due_date: "2026-10-02" }, at("2026-10-01T18:00:00Z")),
      false,
    );
  });

  it("converte HH:MM em minutos", () => {
    assert.equal(timeToMinutes("07:05"), 425);
  });
});

describe("avisos de tarefas pendentes por horário", () => {
  it("o horário vigente é o último que já passou", () => {
    assert.equal(dueNudgeSlot(8), null);
    assert.equal(dueNudgeSlot(9), 9);
    assert.equal(dueNudgeSlot(11), 9);
    assert.equal(dueNudgeSlot(12), 12);
    assert.equal(dueNudgeSlot(17), 15);
    assert.equal(dueNudgeSlot(18), 18);
    assert.equal(dueNudgeSlot(23), 21);
  });

  it("a chave do aviso identifica dia e horário", () => {
    assert.equal(nudgeKey("2026-11-29", 9), "2026-11-29@09");
    assert.notEqual(nudgeKey("2026-11-29", 12), nudgeKey("2026-11-29", 15));
    assert.notEqual(nudgeKey("2026-11-29", 9), nudgeKey("2026-11-30", 9));
  });

  it("até 3 nomes no aviso e o resto em 'e mais N'", () => {
    assert.equal(summarizeTitles([]), "");
    assert.equal(summarizeTitles(["Pagar conta"]), "Pagar conta");
    assert.equal(summarizeTitles(["A", "B", "C"]), "A, B, C");
    assert.equal(summarizeTitles(["A", "B", "C", "D", "E"]), "A, B, C e mais 2");
  });

  it("títulos longos e com espaços quebrados ficam legíveis", () => {
    assert.equal(summarizeTitles(["  Ligar \n para   o dentista "]), "Ligar para o dentista");
    const long = summarizeTitles(["x".repeat(80)]);
    assert.equal(long.length, 40);
    assert.ok(long.endsWith("…"));
    assert.equal(summarizeTitles(["   "]), "Sem título");
  });

  it("emoji não é partido ao cortar um título longo", () => {
    const cut = summarizeTitles(["💊".repeat(50)]);
    assert.equal(Array.from(cut).length, 40);
    assert.equal(cut, `${"💊".repeat(39)}…`);
  });
});

describe("assunto do VAPID", () => {
  it("mantém mailto: e https: como estão", () => {
    assert.equal(normalizeVapidSubject("mailto:voce@exemplo.com"), "mailto:voce@exemplo.com");
    assert.equal(normalizeVapidSubject("https://exemplo.com"), "https://exemplo.com");
  });

  it("acrescenta mailto: quando veio só o e-mail", () => {
    assert.equal(normalizeVapidSubject("  voce@exemplo.com "), "mailto:voce@exemplo.com");
  });
});

describe("formato das chaves VAPID", () => {
  it("pública: 87 caracteres começando com B; chave do Supabase não passa", () => {
    assert.equal(isValidVapidPublicKey("B" + "A".repeat(86)), true);
    assert.equal(isValidVapidPublicKey("sb_publishable_" + "A".repeat(31)), false);
    assert.equal(isValidVapidPublicKey("B" + "A".repeat(85)), false);
    assert.equal(isValidVapidPublicKey(" B" + "A".repeat(86)), false);
    assert.equal(isValidVapidPublicKey(undefined), false);
  });

  it("privada: 43 caracteres; chave do Supabase não passa", () => {
    assert.equal(isValidVapidPrivateKey("A".repeat(43)), true);
    assert.equal(isValidVapidPrivateKey("sb_secret_" + "A".repeat(31)), false);
    assert.equal(isValidVapidPrivateKey(undefined), false);
  });
});

describe("lembrete por hábito", () => {
  const at = (iso: string) => localMoment(new Date(iso), "America/Sao_Paulo");

  it("dispara no horário e até 1h depois, nunca antes", () => {
    // lembrete às 18:30 (hora de São Paulo = 21:30 UTC)
    assert.equal(isHabitReminderDue("18:30:00", at("2026-10-08T21:29:00Z")), false);
    assert.equal(isHabitReminderDue("18:30:00", at("2026-10-08T21:30:00Z")), true);
    assert.equal(isHabitReminderDue("18:30", at("2026-10-08T22:29:00Z")), true);
    assert.equal(isHabitReminderDue("18:30", at("2026-10-08T22:30:00Z")), false);
  });

  it("respeita o fuso do usuário", () => {
    // 21:30 UTC é 06:30 em Tóquio do dia seguinte: lembrete das 18:30 não dispara
    const tokyo = localMoment(new Date("2026-10-08T21:30:00Z"), "Asia/Tokyo");
    assert.equal(isHabitReminderDue("18:30", tokyo), false);
  });
});
