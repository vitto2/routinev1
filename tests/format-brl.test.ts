import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatBRL, formatBRLCompact, parseBRL } from "@/lib/format";

/** Intl põe um espaço não separável depois do R$; o teste compara com espaço comum. */
const plain = (text: string) => text.replace(/ /g, " ");

describe("valores em reais", () => {
  it("formata centavos como moeda brasileira", () => {
    assert.equal(plain(formatBRL(100001)), "R$ 1.000,01");
    assert.equal(plain(formatBRL(0)), "R$ 0,00");
  });

  it("formata de forma compacta, para rótulos de gráfico", () => {
    assert.equal(plain(formatBRLCompact(120000000)), "R$ 1,2 mi");
  });

  it("lê o que a pessoa digita em reais", () => {
    assert.equal(parseBRL("1.234,56"), 123456);
    assert.equal(parseBRL("R$ 80"), 8000);
    assert.equal(parseBRL("1234.5"), 123450);
    assert.equal(parseBRL("1.234"), 123400);
  });

  it("recusa valor vazio, zero, texto e mais de duas casas decimais", () => {
    assert.equal(parseBRL(""), null);
    assert.equal(parseBRL("0"), null);
    assert.equal(parseBRL("abc"), null);
    assert.equal(parseBRL("12,345"), null);
  });
});
