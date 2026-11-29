import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildNudge, nudgeSlotDue } from "@/lib/notifications/nudge";

const DAY = "2026-11-29";

describe("aviso de tarefas pendentes", () => {
  it("sem nada pendente, não há aviso", () => {
    assert.equal(buildNudge({ slot: 12, date: DAY, overdue: [], today: [], habitsLeft: 0 }), null);
  });

  it("hábitos pendentes só entram no primeiro aviso do dia", () => {
    assert.equal(buildNudge({ slot: 12, date: DAY, overdue: [], today: [], habitsLeft: 2 }), null);
    const first = buildNudge({ slot: 9, date: DAY, overdue: [], today: [], habitsLeft: 2 });
    assert.equal(first?.body, "2 hábitos pendentes.");
  });

  it("lista as atrasadas antes das de hoje, pelo nome", () => {
    const msg = buildNudge({
      slot: 12,
      date: DAY,
      overdue: ["Relatório"],
      today: ["Pagar conta", "Ligar para o dentista"],
      habitsLeft: 0,
    });
    assert.equal(msg?.body, "Atrasadas: Relatório. Hoje: Pagar conta, Ligar para o dentista.");
  });

  it("às 9h junta hábitos, atrasadas e de hoje", () => {
    const msg = buildNudge({ slot: 9, date: DAY, overdue: ["Relatório"], today: ["Pagar conta"], habitsLeft: 1 });
    assert.equal(msg?.body, "1 hábito pendente. Atrasadas: Relatório. Hoje: Pagar conta.");
    assert.equal(msg?.title, "Seu dia no Routine");
  });

  it("o título acompanha o horário: tarde é 'Tarefas pendentes', noite é 'Não esqueça de hoje'", () => {
    const title = (slot: number) =>
      buildNudge({ slot, date: DAY, overdue: [], today: ["X"], habitsLeft: 0 })?.title;
    assert.equal(title(12), "Tarefas pendentes");
    assert.equal(title(15), "Tarefas pendentes");
    assert.equal(title(18), "Não esqueça de hoje");
    assert.equal(title(21), "Não esqueça de hoje");
  });

  it("cada horário e cada dia têm tag própria, para o aviso chegar como novo", () => {
    const tag = (date: string, slot: number) =>
      buildNudge({ slot, date, overdue: [], today: ["X"], habitsLeft: 0 })?.tag;
    assert.notEqual(tag(DAY, 12), tag(DAY, 15));
    assert.notEqual(tag(DAY, 12), tag("2026-11-30", 12));
  });
});

describe("controle de horário já tratado", () => {
  it("antes das 9h não há aviso", () => {
    assert.equal(nudgeSlotDue(null, DAY, 8), null);
  });

  it("no horário dispara uma vez e não repete na mesma faixa", () => {
    assert.equal(nudgeSlotDue(null, DAY, 12), 12);
    assert.equal(nudgeSlotDue(`${DAY}@12`, DAY, 12), null);
    assert.equal(nudgeSlotDue(`${DAY}@12`, DAY, 14), null);
    assert.equal(nudgeSlotDue(`${DAY}@12`, DAY, 15), 15);
  });

  it("no dia seguinte, o horário das 9h volta a valer", () => {
    assert.equal(nudgeSlotDue(`${DAY}@21`, "2026-11-30", 9), 9);
  });

  it("cron atrasado manda um aviso só, do horário mais recente", () => {
    // Ainda não saiu nada hoje e são 14h: sai o das 12h, uma vez.
    assert.equal(nudgeSlotDue(`${DAY}@09`, DAY, 14), 12);
    assert.equal(nudgeSlotDue(`${DAY}@12`, DAY, 14), null);
  });
});
