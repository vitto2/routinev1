import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatDayMonth,
  formatDayMonthShort,
  formatLongDate,
  formatMonthShort,
  greetingFor,
} from "@/lib/dates/long";

describe("datas por extenso", () => {
  it("data completa com só a primeira letra em maiúscula (não 'De Dezembro')", () => {
    assert.equal(formatLongDate("2026-12-01"), "Terça-feira, 1 de dezembro");
  });

  it("dia e mês por extenso, em minúsculas", () => {
    assert.equal(formatDayMonth("2026-09-20"), "20 de setembro");
  });

  it("formato curto para linhas estreitas, sem ponto da abreviação", () => {
    assert.equal(formatDayMonthShort("2026-11-30"), "30 nov");
    assert.equal(formatDayMonthShort("2026-10-05"), "5 out");
  });

  it("mês abreviado sem o ponto que o pt-BR põe", () => {
    assert.equal(formatMonthShort("2026-09-01"), "set");
  });

  it("saudação pela hora", () => {
    assert.equal(greetingFor(7), "Bom dia");
    assert.equal(greetingFor(13), "Boa tarde");
    assert.equal(greetingFor(23), "Boa noite");
  });

  it("não muda de dia por causa do fuso (meio-dia UTC)", () => {
    // 2026-12-01 à meia-noite no fuso do Brasil ainda é o dia 1 para qualquer fuso de -12 a +11.
    assert.equal(formatDayMonthShort("2026-12-01"), "1 dez");
  });
});
