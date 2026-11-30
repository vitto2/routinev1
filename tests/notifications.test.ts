import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NUDGE_HOURS, localMoment, summarizeTitles } from "@/lib/notifications/schedule";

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

describe("horários sugeridos", () => {
  it("9h, 12h, 15h, 18h e 21h", () => {
    assert.deepEqual([...NUDGE_HOURS], [9, 12, 15, 18, 21]);
  });
});

describe("nomes no texto do aviso", () => {
  it("até 3 nomes e o resto em 'e mais N'", () => {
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
